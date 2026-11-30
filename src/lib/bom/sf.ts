import { IN_TO_M, YD_TO_M } from './constants';
import type { SfSpec } from './types';

/** kg per m² of a semi-finished roll spec (SF_Master!O). Null when weight or dimensions are missing. */
export function sfKgPerM2(sf: SfSpec): number | null {
  if (!sf.weightStd || !sf.widthIn || !sf.rollLengthYd) return null;
  return sf.weightStd / (sf.widthIn * IN_TO_M * sf.rollLengthYd * YD_TO_M);
}
