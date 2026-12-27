/**
 * Closes the product dialog when a link inside it leads to this page. One of
 * these per storefront route: a catch-all here would also claim every other
 * route in the app, which strict route matching rejects.
 */
export default function ModalClosed() {
  return null;
}
