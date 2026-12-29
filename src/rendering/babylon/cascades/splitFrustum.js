// From @takram/three-clouds 0.7.6, MIT. See public/assets/takram-notices.txt.
const modes = {
    uniform: (count, near, far, _, result = [])=>{
        for(let i = 0; i < count; ++i){
            result[i] = (near + (far - near) * (i + 1) / count) / far;
        }
        result.length = count;
        return result;
    },
    logarithmic: (count, near, far, _, result = [])=>{
        for(let i = 0; i < count; ++i){
            result[i] = near * (far / near) ** ((i + 1) / count) / far;
        }
        result.length = count;
        return result;
    },
    practical: (count, near, far, lambda = 0.5, result = [])=>{
        for(let i = 0; i < count; ++i){
            const uniform = (near + (far - near) * (i + 1) / count) / far;
            const logarithmic = near * (far / near) ** ((i + 1) / count) / far;
            result[i] = (1 - lambda) * uniform + lambda * logarithmic;
        }
        result.length = count;
        return result;
    }
};
export const frustumSplitFunctions = modes;
export function splitFrustum(mode, count, near, far, lambda, result = []) {
    return modes[mode](count, near, far, lambda, result);
}
