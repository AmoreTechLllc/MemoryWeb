import { f7 } from "framework7-react";

/** A short line over whatever screen is open, such as "Posted" after the composer has closed. */
export function toast(text: string) {
  f7.toast.create({ text, closeTimeout: 2600, position: "bottom", cssClass: "paper-toast", destroyOnClose: true }).open();
}
