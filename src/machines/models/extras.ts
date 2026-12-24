/** Things drawn through the machine pipeline that are not machines themselves. */
import { PAL } from '@/shared/render';
import { buildModel } from './index';
import type { ModelData } from '../kit';

/** Parts: 1 body, 2 left hand, 3 right hand. */
export const internModel = (): ModelData => buildModel('internOffice', (k) => { k.autoPorts = false; k.person(0, 0, 0, { seed: 5, look: { hat: 'propeller', cloth: PAL.sage, hatColor: PAL.brass, trim: PAL.officeBlue, outfit: 'tie', glasses: 'none', hair: 'short', height: 0.92 } }); }, 'intern');
/** Glass pipe between two tube stations, one metre long along Z, stretched by the instance. */
export const tubePipeModel = (): ModelData => buildModel('tubeMail', (k) => {
  k.autoPorts = false; k.cyl(0, 0, 0, 0.26, 1, 0xcfe6e4, { axis: 'z', surf: 'glass', bevel: 0 });
  for (const z of [-0.33, 0, 0.33]) k.cyl(0, 0, z, 0.3, 0.012, PAL.brass, { axis: 'z', bevel: 0 });
}, 'tubePipe');
