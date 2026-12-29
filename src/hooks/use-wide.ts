import { useWindowDimensions } from 'react-native';

/** True on a PC or a wide tablet, where the menu is on the left and Beranda has two columns. */
export const useWide = () => useWindowDimensions().width >= 1024;
