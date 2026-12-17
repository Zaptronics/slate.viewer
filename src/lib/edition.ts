// Statically selected public edition: no runtime plugin discovery or loading.
import type { Brand, HeaderAddition, SettingsAddition, SecurityAddition, SpacePageAddition, TourGuide, BusinessTemplate } from './editionTypes';
export const brand: Brand = { name: 'Metatrash' };
export const headerAdditions: HeaderAddition[] = [];
export const settingsAdditions: SettingsAddition[] = [];
export const securityAdditions: SecurityAddition[] = [];
export const spacePageAdditions: SpacePageAddition[] = [];
export const tourGuide: TourGuide | null = null;
/** Ready-made business setups for File → New from Business Template… (0.101.0): none in the public edition, so the item is hidden. */
export const businessTemplates: BusinessTemplate[] = [];
