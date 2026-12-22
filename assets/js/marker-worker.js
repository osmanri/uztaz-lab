import {find,gray} from './marker.js?v=1';
self.onmessage=({data:{image,max}})=>self.postMessage(find(gray(image),max));
