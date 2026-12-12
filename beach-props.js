import {ground} from './terrain.js';
export const crates=[[-13.45,7.86],[-11,13],[13,23],[14,25],[3,27]].map(([x,z])=>({
  x,z,y:ground(x,z)+.245,w:.63,h:.49,d:.49,color:'#7a6349'
}));
