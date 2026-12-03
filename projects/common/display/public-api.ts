/**
 * @module `@cngx/common/display`
 *
 * Display-only atoms: no behavior, no state beyond presentational flags.
 * Icons, avatars, badges, dividers - building blocks that render content
 * without reacting to user input. For interactive atoms (ripple, async-click,
 * nav badges) see `@cngx/common/interactive`.
 */
export { CngxIcon } from './icon/icon.component';
/** @internal */
export { CngxIconSvg } from './icon/icon-svg.component';
/** @internal */
export { createIconSvgElement, type CngxIconSvgElement } from './icon/icon-svg-element';
export {
  CngxSegmentedProgress,
  type SegmentState,
} from './segmented-progress/segmented-progress.component';
export { CngxDivider } from './divider/divider.directive';
export { CngxAvatar } from './avatar/avatar.component';
export { CngxAvatarGroup } from './avatar-group/avatar-group.component';
export {
  CngxBadge,
  type CngxBadgeColor,
  type CngxBadgePosition,
} from './badge/badge.directive';
export { CngxChip } from './chip/chip.component';
/** @internal */
export { CNGX_CHIP_LEAF, type CngxChipLeaf } from './chip/chip-leaf.token';
export { CngxStatus, type StatusTone } from './status/status.component';
export { CngxMetaList } from './meta/meta-list.component';
export { CngxMeta } from './meta/meta.component';
export { CngxCheckboxIndicator } from './checkbox-indicator/checkbox-indicator.component';
export { CngxRadioIndicator } from './radio-indicator/radio-indicator.component';
export {
  type CngxRadioConfig,
  type CngxRadioSkin,
} from './radio-indicator/config/radio.config';
export { CNGX_RADIO_CONFIG } from './radio-indicator/config/radio.config.defaults';
export {
  provideRadioConfig,
  provideRadioConfigAt,
  type CngxRadioConfigFeature,
} from './radio-indicator/config/provide-radio-config';
export { injectRadioConfig } from './radio-indicator/config/inject-radio-config';
export { withRadioSkin } from './radio-indicator/config/features';
export { CngxTime } from './time/time.component';
export { CngxPasswordStrengthMeter } from './password-strength-meter/password-strength-meter.component';
export {
  CngxTag,
  type CngxTagVariant,
  type CngxTagColor,
  type CngxTagSize,
} from './tag/tag.directive';
export { type CngxTagConfig } from './tag/config/tag.config';
export { CNGX_TAG_CONFIG } from './tag/config/tag.config.defaults';
export {
  provideTagConfig,
  provideTagConfigAt,
  type CngxTagConfigFeature,
} from './tag/config/provide-tag-config';
export { injectTagConfig } from './tag/config/inject-tag-config';
export {
  withTagDefaults,
  withTagGroupDefaults,
  withTagColors,
  withTagSlots,
} from './tag/config/features';
export { CngxTagLabel } from './tag/slots/tag-label.directive';
export { CngxTagPrefix } from './tag/slots/tag-prefix.directive';
export { CngxTagSuffix } from './tag/slots/tag-suffix.directive';
export {
  type CngxTagSlotContext,
  type CngxTagLabelContext,
  type CngxTagPrefixContext,
  type CngxTagSuffixContext,
} from './tag/slots/tag-slot.context';
export {
  CNGX_TAG_GROUP,
  type CngxTagGroupHost,
} from './tag-group/tag-group.token';
export {
  CngxTagGroup,
  type CngxTagGroupGap,
  type CngxTagGroupAlign,
} from './tag-group/tag-group.component';
export { CngxTagGroupHeader } from './tag-group/slots/tag-group-header.directive';
export { CngxTagGroupAccessory } from './tag-group/slots/tag-group-accessory.directive';
export {
  type CngxTagGroupSlotContext,
  type CngxTagGroupHeaderContext,
  type CngxTagGroupAccessoryContext,
} from './tag-group/slots/tag-group-slot.context';
export {
  CNGX_DISPLAY_I18N,
  injectDisplayI18n,
  provideDisplayI18n,
  withDisplayI18nLabels,
  type CngxAvatarStatus,
  type CngxDisplayI18n,
  type CngxDisplayI18nFeature,
} from './i18n/display-i18n';
export {
  CNGX_DISPLAY_LANGUAGE_EN,
  type CngxDisplayLanguageSection,
} from './i18n/display-language-section';
