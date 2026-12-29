import type { ViewStyle } from 'react-native';

/** Keeps content in the middle of a big screen instead of stretching it. Phones are narrower than this. */
export const centered: ViewStyle = { width: '100%', maxWidth: 720, alignSelf: 'center' };

/** The contentContainerStyle of every scrolling screen. */
export const page: ViewStyle = { ...centered, padding: 16, gap: 16 };
