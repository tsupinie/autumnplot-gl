import { autoZoomGridMixin } from "./AutoZoom";
import { gridCoordinateMixin } from "./GridCoordinates";
import { StructuredGrid } from "./StructuredGrid";

interface PlateCarreeGridOpts {
    thin_x?: number;
    thin_y?: number;
    is_global?: boolean;
};

/** 
 * A plate carree (a.k.a. lat/lon) grid with uniform grid spacing 
 *
 * ## Plot Component Compatibility
 * - :white_check_mark: `Fill`
 * - :white_check_mark: `Raster`
 * - :white_check_mark: `Contour`
 * - :white_check_mark: `Paintball`
 * - :white_check_mark: `Barbs`
 * - :white_check_mark: `Hodographs`
 * - :white_check_mark: `StationPlot`
 */
class PlateCarreeGrid extends autoZoomGridMixin(gridCoordinateMixin(StructuredGrid)) {
    public readonly ll_lon: number;
    public readonly ll_lat: number;
    public readonly ur_lon: number;
    public readonly ur_lat: number;

    /**
     * Create a plate carree grid
     * @param ni     - The number of grid points in the i (longitude) direction
     * @param nj     - The number of grid points in the j (latitude) direction
     * @param ll_lon - The longitude of the lower left corner of the grid
     * @param ll_lat - The latitude of the lower left corner of the grid
     * @param ur_lon - The longitude of the upper right corner of the grid
     * @param ur_lat - The latitude of the upper right corner of the grid
     */
    constructor(ni: number, nj: number, ll_lon: number, ll_lat: number, ur_lon: number, ur_lat: number, opts?: PlateCarreeGridOpts) {
        opts = opts === undefined ? {} : opts;
        const is_global = opts.is_global === undefined ? false : opts.is_global;

        super('latlon', true, is_global, ni, nj, opts);

        this.ll_lon = ll_lon;
        this.ll_lat = ll_lat;
        this.ur_lon = ur_lon;
        this.ur_lat = ur_lat;

        this.setupCoordinateCaches(ll_lon, ur_lon, ll_lat, ur_lat);
    }

    /** @internal */
    public copy(opts?: {ni?: number, nj?: number, ll_lon?: number, ll_lat?: number, ur_lon?: number, ur_lat?: number}) {
        opts = opts !== undefined ? opts : {};
        const ni = opts.ni !== undefined ? opts.ni : this.ni;
        const nj = opts.nj !== undefined ? opts.nj : this.nj;
        const ll_lon = opts.ll_lon !== undefined ? opts.ll_lon : this.ll_lon;
        const ll_lat = opts.ll_lat !== undefined ? opts.ll_lat : this.ll_lat;
        const ur_lon = opts.ur_lon !== undefined ? opts.ur_lon : this.ur_lon;
        const ur_lat = opts.ur_lat !== undefined ? opts.ur_lat : this.ur_lat;

        return new PlateCarreeGrid(ni, nj, ll_lon, ll_lat, ur_lon, ur_lat);
    }

    /** @internal */
    public transform(x: number, y: number, opts?: {inverse?: boolean}) {
        return [x, y] as [number, number];
    }

    /** @internal */
    public getThinnedGrid(thin_fac: number, map_max_zoom: number) {
        const {ni, nj, thin_x, thin_y, ll_x: ll_lon, ll_y: ll_lat, ur_x: ur_lon, ur_y: ur_lat} = 
            this.thinnedGridParameters(thin_fac, map_max_zoom, this.ll_lon, this.ll_lat, this.ur_lon, this.ur_lat);

        return new PlateCarreeGrid(ni, nj, ll_lon, ll_lat, ur_lon, ur_lat,
                                   {is_global: this.is_global, thin_x: this.thin_x * thin_x, thin_y: this.thin_y * thin_y}) as this;
    }
}

export {PlateCarreeGrid};