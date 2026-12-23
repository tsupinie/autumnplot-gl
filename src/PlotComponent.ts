
import * as Comlink from 'comlink';

import { getOS } from "./utils";
import { PlotLayerWorker } from './PlotLayer.worker';
import { ContourCreatorWorker } from './ContourCreator.worker';
import { MapLikeType } from './Map';
import { RenderMethodArg, TypedArrayStr, WebGLAnyRenderingContext, isWebGL2Ctx } from './AutumnTypes';
import { WorkerPool, createWorkerPool } from './WorkerPool';

const worker = new Worker(new URL('./PlotLayer.worker', import.meta.url), {type: 'module'});
const layer_worker = Comlink.wrap<PlotLayerWorker>(worker);

let c_worker_pool: WorkerPool<ContourCreatorWorker> | null = null;
function getContourWorkerPool(wasm_base_url: string | undefined, n_workers: number) {
    if (c_worker_pool !== null) {
        return c_worker_pool;
    }

    const c_workers = [];
    for (let iw = 0; iw < n_workers; iw++) {
        c_workers.push(new Worker(new URL('./ContourCreator.worker', import.meta.url), {type: 'module'}));
    }

    const pool = createWorkerPool<ContourCreatorWorker>(c_workers, wkr => wkr.init(wasm_base_url));
    c_worker_pool = pool;
    return pool;
}

/** Base class for all plot components */
abstract class PlotComponent<MapType extends MapLikeType> {
    public abstract onAdd(map: MapType, gl: WebGLAnyRenderingContext) : Promise<void>;
    public abstract render(gl: WebGLAnyRenderingContext, arg: RenderMethodArg) : void;
}

function getGLFormatTypeAlignment(gl: WebGLAnyRenderingContext, array_dtype: TypedArrayStr) {
    let format, type, row_alignment;
    const is_webgl2 = isWebGL2Ctx(gl);

    if (array_dtype == 'float16') {
        const ext = gl.getExtension('OES_texture_half_float');
        const ext_lin = gl.getExtension('OES_texture_half_float_linear');

        if (is_webgl2) {
            format = gl.R16F;
            type = gl.HALF_FLOAT;
        }
        else {
            if (ext === null || ext_lin === null)
                throw "Float16 data are not supported on this hardware. Try Float32 data instead.";

            format = gl.LUMINANCE;
            type = ext.HALF_FLOAT_OES;
        }

        row_alignment = 2;
    }
    else if (array_dtype == 'float32') {
        const ext = gl.getExtension('OES_texture_float');
        const ext_lin = gl.getExtension('OES_texture_float_linear');

		// As of 11/3/2023, Safari/WebKit on iOS reports as supporting float textures,
		// but really doesn't. It just silently fails. In WebGL 1, Safari/Webkit returns
		// null for ext_lin here, but in WebGL2, both ext vars are null because they were 
		// merged into the standard. This means that to properly fail for iOS devices using
		// WebGL2, we have to hard code an OS check... this OS check also works when uers
		// request desktop-mode websites.
		if ((!is_webgl2 && ext === null) || (!is_webgl2 && ext_lin === null) || (getOS() === 'iOS')) {	
            throw "Float32 data are not supported on this hardware. Try Float16 data instead.";
        }

        format = is_webgl2 ? gl.R32F : gl.LUMINANCE;
        type = gl.FLOAT;
        row_alignment = 4;
    }
    else if (array_dtype == 'uint16') {
        format = is_webgl2 ? gl.R16UI : gl.LUMINANCE;
        type = gl.UNSIGNED_SHORT;
        row_alignment = 2;
    }
    else if (array_dtype == 'uint32') {
        format = is_webgl2 ? gl.R32UI : gl.LUMINANCE;
        type = gl.UNSIGNED_INT;
        row_alignment = 4;
    }
    else if (array_dtype == 'int16') {
        format = is_webgl2 ? gl.R16I : gl.LUMINANCE;
        type = gl.SHORT;
        row_alignment = 2;
    }
    else if (array_dtype == 'int32') {
        format = is_webgl2 ? gl.R32I : gl.LUMINANCE;
        type = gl.INT;
        row_alignment = 4;
    }
    else {
        format = is_webgl2 ? gl.R8UI : gl.LUMINANCE;
        type = gl.UNSIGNED_BYTE;

        row_alignment = 1;
    }

    return {format: format, type: type, row_alignment: row_alignment};
}

export { PlotComponent, layer_worker, getContourWorkerPool, getGLFormatTypeAlignment };
