import { supabase } from "../lib/supabase";

const bucket = "pulih-education";
const projectUrl =
  import.meta.env.VITE_SUPABASE_URL || import.meta.env.EXPO_PUBLIC_SUPABASE_URL;
const publicKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export type UploadedVideo = { path: string; url: string };

export async function uploadEducationVideo(
  file: File,
  onProgress: (progress: number) => void,
): Promise<UploadedVideo> {
  if (!supabase || !projectUrl || !publicKey)
    throw new Error("Environment Supabase belum diatur.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session)
    throw (
      error ??
      new Error("Sesi login berakhir. Masuk kembali untuk mengunggah video.")
    );

  const safeName = file.name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-100);
  const path = `${data.session.user.id}/${crypto.randomUUID()}-${safeName}`;
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(
      "POST",
      `${projectUrl}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`,
    );
    request.setRequestHeader("apikey", publicKey);
    request.setRequestHeader(
      "Authorization",
      `Bearer ${data.session!.access_token}`,
    );
    request.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream",
    );
    request.setRequestHeader("Cache-Control", "3600");
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () =>
      reject(new Error("Koneksi terputus saat mengunggah video."));
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(
            new Error(
              `Unggahan gagal (${request.status}): ${request.responseText || request.statusText}`,
            ),
          );
    request.send(file);
  });
  onProgress(100);
  return {
    path,
    url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl,
  };
}

export async function discardEducationVideo(path: string) {
  if (!supabase) return;
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw error;
}
