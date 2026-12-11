import Swal from "sweetalert2";

const themeColors = () => {
  const dark = document.documentElement.dataset.theme === "dark";
  return {
    background: dark ? "#17191e" : "#ffffff",
    color: dark ? "#f4f5f7" : "#202124",
    confirmButtonColor: dark ? "#f07818" : "#dc6812",
    cancelButtonColor: dark ? "#343941" : "#747b84",
  };
};

export const alerts = {
  info: (title: string, text?: string) =>
    Swal.fire({
      ...themeColors(),
      icon: "info",
      title,
      text,
      confirmButtonText: "Mengerti",
    }),
  success: (title: string, text?: string) =>
    Swal.fire({
      ...themeColors(),
      icon: "success",
      title,
      text,
      confirmButtonText: "Mengerti",
    }),
  error: (error: unknown) =>
    Swal.fire({
      ...themeColors(),
      icon: "error",
      title: "Tidak dapat menyimpan",
      text:
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "Terjadi kesalahan. Coba kembali.",
      confirmButtonText: "Tutup",
    }),
  loginError: (message: string) =>
    Swal.fire({
      ...themeColors(),
      icon: "error",
      title: "Login gagal",
      text: message,
      confirmButtonText: "Tutup",
    }),
  confirmDelete: async (label: string) => {
    const result = await Swal.fire({
      ...themeColors(),
      icon: "warning",
      title: "Hapus data ini?",
      text: label,
      showCancelButton: true,
      confirmButtonText: "Ya, hapus",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });
    return result.isConfirmed;
  },
  confirmVideoSave: async () => {
    const result = await Swal.fire({
      ...themeColors(),
      icon: "success",
      title: "Video sudah terunggah",
      text: "Apakah video ini akan disimpan bersama artikel?",
      showCancelButton: true,
      confirmButtonText: "Ya, gunakan video",
      cancelButtonText: "Tidak, buang video",
      reverseButtons: true,
    });
    return result.isConfirmed;
  },
};
