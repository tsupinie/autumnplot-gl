import { WGLBuffer } from "autumn-wgl";
import { TypedArray, WebGLAnyRenderingContext } from "../AutumnTypes";
import { argMin, getArrayConstructor, getMinZoom } from "../utils";
import { EarthCoords, Grid, GridType, NumberIndexable } from "./Grid";
import { layer_worker } from "../PlotComponent";
import { domainBufferMixin } from "./DomainBuffer";
import { GridElement } from "./GridCoordinates";

interface DomainBufferOpts {
    margin_r?: boolean;
    margin_s?: boolean;
}

async function makeCartesianDomainBuffers(gl: WebGLAnyRenderingContext, grid: StructuredGrid, simplify_ni: number, simplify_nj: number, opts?: DomainBufferOpts) {
    opts = opts === undefined ? {} : opts;
    const use_margin_r = opts.margin_r === undefined ? true : opts.margin_r;
    const use_margin_s = opts.margin_s === undefined ? true : opts.margin_s;

    const texcoord_margin_r = use_margin_r ? 1 / (2 * grid.ni) : 0;
    const texcoord_margin_s = use_margin_s ? 1 / (2 * grid.nj) : 0;

    const grid_element_i = use_margin_r ? 'center' : 'edge';
    const grid_element_j = use_margin_s ? 'center' : 'edge';

    const domain_ni = use_margin_r ? simplify_ni : simplify_ni + 1;
    const domain_nj = use_margin_s ? simplify_nj : simplify_nj + 1;

    const {lats: field_lats, lons: field_lons} = grid.getEarthCoords(simplify_ni, simplify_nj, grid_element_i, grid_element_j);
    const domain_coords = await layer_worker.makeDomainVerticesAndTexCoords(field_lats, field_lons, domain_ni, domain_nj, texcoord_margin_r, texcoord_margin_s);

    const vertices = new WGLBuffer(gl, domain_coords['vertices'], 2, gl.TRIANGLE_STRIP);
    const texcoords = new WGLBuffer(gl, domain_coords['tex_coords'], 2, gl.TRIANGLE_STRIP);

    return {'vertices': vertices, 'texcoords': texcoords};
}

interface StructuredGridOpts {
    thin_x?: number;
    thin_y?: number;
};

/** A structured grid (in this case meaning a cartesian grid with i and j coordinates) */
abstract class StructuredGrid extends domainBufferMixin(Grid) {
    protected readonly thin_x: number;
    protected readonly thin_y: number;

    constructor(type: GridType, is_conformal: boolean, is_global: boolean, ni: number, nj: number, opts?: StructuredGridOpts) {
        super(type, is_conformal, is_global, ni, nj);

        opts = opts === undefined ? {} : opts;
        this.thin_x = opts.thin_x === undefined ? 1 : opts.thin_x;
        this.thin_y = opts.thin_y === undefined ? 1 : opts.thin_y;
    }

    public abstract getEarthCoords(ni?: number, nj?: number, which_i?: GridElement, which_j?: GridElement): EarthCoords;

    /** @internal */
    protected xyThinFromMaxZoom(thin_fac: number, map_max_zoom: number) {
        const n_density_tiers = Math.log2(thin_fac);
        const n_inaccessible_tiers = Math.max(n_density_tiers + 1 - map_max_zoom, 0);
        const xy_thin = Math.pow(2, n_inaccessible_tiers);

        return [xy_thin, xy_thin] as [number, number];
    }

    protected thinnedGridParameters(thin_fac: number, map_max_zoom: number, ll_x: number, ll_y: number, ur_x: number, ur_y: number) {
        const [thin_x, thin_y] = this.xyThinFromMaxZoom(thin_fac, map_max_zoom);

        const dx = (ur_x - ll_x) / this.ni;
        const dy = (ur_y - ll_y) / this.nj;

        const ni = Math.ceil(this.ni / thin_x);
        const nj = Math.ceil(this.nj / thin_y);
        const ni_remove = (this.ni - 1) % thin_x;
        const nj_remove = (this.nj - 1) % thin_y;
        const new_ll_x = ll_x;
        const new_ll_y = ll_y;
        const new_ur_x = ur_x - ni_remove * dx;
        const new_ur_y = ur_y - nj_remove * dy;
        return {ni, nj, thin_x, thin_y, ll_x: new_ll_x, ll_y: new_ll_y, ur_x: new_ur_x, ur_y: new_ur_y};
    }

    /** @internal */
    public getMinVisibleZoom(thin_fac: number) {
        const min_zoom = new Uint8Array(this.ni * this.nj);
        const zoom_thin_fac = thin_fac / Math.max(this.thin_x, this.thin_y);
        for (let ilat = 0; ilat < this.nj * this.thin_y; ilat++) {
            for (let ilon = 0; ilon < this.ni * this.thin_x; ilon++) {
                const idx = ilat * this.ni + ilon;
                min_zoom[idx] = getMinZoom(this.ni, this.nj, ilat, ilon, zoom_thin_fac);
            }
        }

        return min_zoom;
    }

    /** @internal */
    public thinDataArray<ArrayType extends TypedArray>(original_grid: StructuredGrid, ary: ArrayType) {
        const arrayType = getArrayConstructor(ary);
        const new_data = new arrayType(this.ni * this.nj);

        for (let i = 0; i < this.ni; i++) {
            for (let j = 0 ; j < this.nj; j++) {
                const idx_old = i * this.thin_x + original_grid.ni * j * this.thin_y;
                const idx = i + this.ni * j;

                new_data[idx] = ary[idx_old];
            }
        }

        return new_data;
    }

    public abstract copy(opts?: {ni?: number, nj?: number}): Grid;

    protected async makeDomainBuffers(gl: WebGLAnyRenderingContext) {
        const simplify_ni = Math.max(Math.floor(this.ni / 20), 20);
        const simplify_nj = Math.max(Math.floor(this.nj / 20), 20);

        const buffer_opts: DomainBufferOpts = {};

        if (this.is_global) {
            buffer_opts.margin_r = false;
        }

        return makeCartesianDomainBuffers(gl, this, simplify_ni, simplify_nj, buffer_opts);
    }

    public sampleNearestGridPoint<T>(lon: number, lat: number, ary: NumberIndexable<T>, missing_val: T): {sample: T, sample_lon: number, sample_lat: number} {
        const [x, y] = this.transform(lon, lat);
        const {x: xs, y: ys} = this.getGridCoords();

        let ll_x = xs[0];
        let ur_x = xs[xs.length - 1];
        const dx = xs[1] - xs[0];
        let ll_y = ys[0];
        let ur_y = ys[ys.length - 1];
        const dy = ys[1] - ys[0];

        if (dx < 0) [ll_x, ur_x] = [ur_x, ll_x];
        if (dy < 0) [ll_y, ur_y] = [ur_y, ll_y];

        if (x < ll_x - 0.5 * dx || x > ur_x + 0.5 * dx || y < ll_y - 0.5 * dy || y > ur_y + 0.5 * dy) {
            return {sample: missing_val, sample_lon: NaN, sample_lat: NaN};
        }

        const i_min = argMin(xs.map(xv => Math.abs(xv - x)));
        const j_min = argMin(ys.map(yv => Math.abs(yv - y)));
        const idx = i_min + j_min * this.ni;

        const [lon_min, lat_min] = this.transform(xs[i_min], ys[j_min], {inverse: true});

        return {sample: ary[idx], sample_lon: lon_min, sample_lat: lat_min};
    }
}

export {StructuredGrid, makeCartesianDomainBuffers};