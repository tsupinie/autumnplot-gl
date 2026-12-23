import { Float16Array } from "@petamoriken/float16";
import { TypedArray } from "../AutumnTypes";

interface EarthCoords {
    lons: Float32Array;
    lats: Float32Array;
}

interface GridCoords {
    x: Float32Array;
    y: Float32Array;
}

type GridType = 'latlon' | 'latlonrot' | 'lcc' | 'unstructured' | 'radar' | 'geostationary';

const WGS84_SEMIMAJOR = 6378137.0;
const WGS84_SEMIMINOR = 6356752.314245;

type NumberIndexable<T> = {[index: number]: T};

/** The base class for grid types */
abstract class Grid {
    public readonly type: GridType;
    public readonly ni: number;
    public readonly nj: number;
    public readonly is_conformal: boolean;
    public readonly is_global: boolean;

    constructor(type: GridType, is_conformal: boolean, is_global: boolean, ni: number, nj: number) {
        this.type = type;
        this.is_conformal = is_conformal;
        this.ni = ni;
        this.nj = nj;
        this.is_global = is_global;
    }

    public abstract getEarthCoords(): EarthCoords;
    public abstract getGridCoords(): GridCoords;
    public abstract transform(x: number, y: number, opts?: {inverse?: boolean}): [number, number];
    public abstract sampleNearestGridPoint<T>(lon: number, lat: number, ary: NumberIndexable<T>, missing_val: T): {sample: T, sample_lon: number, sample_lat: number};

    public abstract getThinnedGrid(thin_fac: number, map_max_zoom: number): this;
    public abstract thinDataArray<ArrayType extends TypedArray>(original_grid: Grid, ary: ArrayType): ArrayType;

    public listToArray(list: (number | null)[]) {
        const ary = new Float16Array(this.ni * this.nj).fill(parseFloat('nan'));

        list.forEach((item, idat) => {
            if (item === null)
                return;

            ary[idat] = item;
        });

        return ary;
    }

    public abstract copy(): Grid;
}

type AbstractConstructor<T> = abstract new(...args: any[]) => T;

export {Grid, WGS84_SEMIMAJOR, WGS84_SEMIMINOR};
export type {AbstractConstructor, EarthCoords, GridCoords, GridType, NumberIndexable};