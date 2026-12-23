
// Should rename this eventually
import Module from './cpp/marchingsquares';
import { MarchingSquaresModule } from './cpp/marchingsquares';

let msm_promise: Promise<MarchingSquaresModule> | null = null;

interface InitMSModuleOpts {
    document_script?: string;
}

function initMSModule(opts: InitMSModuleOpts) {
    if (msm_promise === null) {
        msm_promise = Module({'locateFile': (fname: string, dir: string) => {
            const path = opts.document_script === undefined ? dir : opts.document_script;
            return path + fname;
        }});
    }

    return msm_promise;
}

export {initMSModule};