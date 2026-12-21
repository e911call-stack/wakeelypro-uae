declare module "arabic-reshaper" {
  /** Convert Arabic logical-order text to presentation forms. */
  export function convertArabic(input: string): string;
  export function convertArabicBack(input: string): string;
}
