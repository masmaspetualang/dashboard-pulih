import type { ReactElement } from "react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";

export const SweetAlert = withReactContent(Swal);

export function openForm(_title: string, content: ReactElement) {
  return SweetAlert.fire({
    title: "",
    html: content,
    showCloseButton: false,
    allowEscapeKey: true,
    allowOutsideClick: true,
    showConfirmButton: false,
    showCancelButton: false,
    width: 620,
    customClass: { popup: "pulih-alert-form" },
  });
}
