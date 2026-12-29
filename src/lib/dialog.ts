/** The browser's own dialogs. Alert from react-native does nothing in a browser. */

/** Asks a yes or no question, and returns true for yes. */
export const ask = (title: string, text: string) => window.confirm(`${title}\n\n${text}`);

/** Shows a message with only an OK button. */
export const tell = (title: string, text: string) => window.alert(`${title}\n\n${text}`);
