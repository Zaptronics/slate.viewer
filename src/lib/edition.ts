// Statically selected public edition: no runtime plugin discovery or loading.
import type { Brand, HeaderAddition, SettingsAddition, SecurityAddition, SpacePageAddition, TourGuide } from './editionTypes';
export const brand: Brand = { name: 'Metatrash' };
export const headerAdditions: HeaderAddition[] = [];
export const settingsAdditions: SettingsAddition[] = [];
export const securityAdditions: SecurityAddition[] = [];
export const spacePageAdditions: SpacePageAddition[] = [];
export const tourGuide: TourGuide | null = null;
