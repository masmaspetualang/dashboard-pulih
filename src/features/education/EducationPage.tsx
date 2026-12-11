import { useState } from "react";
import type React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FiBookOpen,
  FiEdit2,
  FiExternalLink,
  FiPlus,
  FiSearch,
  FiTrash2,
  FiX,
  FiUploadCloud,
} from "react-icons/fi";
import { alerts } from "../../lib/alerts";
import { supabase } from "../../lib/supabase";
import type { Article } from "../../types/models";
import { SweetAlert, openForm } from "../../lib/sweetAlert";
import {
  discardEducationVideo,
  uploadEducationVideo,
} from "../../services/educationVideoService";
import {
  linesToList,
  listToLines,
  readEducationSection,
  readPreventionSection,
  writeEducationSection,
  writePreventionSection,
} from "./educationSections";
export function EducationPage() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const articles = useQuery({
    queryKey: ["education"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("education_articles")
        .select(
          "id,title,disease_name,category,summary,source_name,source_url,is_published,read_time_minutes,video_url,section_education,section_prevention",
        )
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as Article[];
    },
  });
  const save = useMutation({
    mutationFn: async (form: Omit<Article, "id"> & { id?: string }) => {
      const { id, ...body } = form;
      const result = id
        ? await supabase!.from("education_articles").update(body).eq("id", id)
        : await supabase!.from("education_articles").insert({
            ...body,
            author_id: (await supabase!.auth.getUser()).data.user?.id,
          });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      SweetAlert.close();
      void alerts.success("Artikel berhasil disimpan.");
      await qc.invalidateQueries({ queryKey: ["education"] });
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase!
        .from("education_articles")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      void alerts.success("Artikel dihapus.");
      await qc.invalidateQueries({ queryKey: ["education"] });
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const filtered =
    articles.data?.filter((a) =>
      `${a.title} ${a.disease_name} ${a.source_name ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) ?? [];
  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PUSTAKA KESEHATAN</div>
          <h1>Edukasi</h1>
          <p>Kelola artikel, referensi jurnal, dan tautan QR untuk pembaca.</p>
        </div>
        <button
          className="primary"
          onClick={() =>
            void openForm(
              "Artikel edukasi baru",
              <ArticleDialog
                article={null}
                saving={save.isPending}
                onClose={() => SweetAlert.close()}
                onSave={(value) => save.mutate(value)}
              />,
            )
          }
        >
          <FiPlus /> Artikel baru
        </button>
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Artikel edukasi</h2>
            <p>{articles.data?.length ?? 0} konten tersimpan di Supabase.</p>
          </div>
          <label className="table-search">
            <FiSearch />
            <input
              placeholder="Cari artikel atau jurnal"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ARTIKEL</th>
                <th>REFERENSI</th>
                <th>STATUS</th>
                <th>WAKTU BACA</th>
                <th>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {articles.isLoading ? (
                <tr>
                  <td colSpan={5}>
                    <div className="table-loading">
                      <span className="spinner" />
                      Memuat artikel…
                    </div>
                  </td>
                </tr>
              ) : articles.isError ? (
                <tr>
                  <td colSpan={5} className="table-error">
                    {(articles.error as Error).message}
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="table-person">
                        <div className="stat-icon violet">
                          <FiBookOpen />
                        </div>
                        <span>
                          <strong>{a.title}</strong>
                          <small>
                            {a.disease_name} · {a.category}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {a.source_name || "—"}
                      {a.source_url && (
                        <a
                          className="inline-link"
                          href={a.source_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <FiExternalLink />
                        </a>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${a.is_published ? "published" : "draft"}`}
                      >
                        {a.is_published ? "Terbit" : "Draft"}
                      </span>
                    </td>
                    <td>{a.read_time_minutes} menit</td>
                    <td>
                      <div className="table-action-group">
                      <button
                        className="icon-button"
                        aria-label="Edit artikel"
                        onClick={() =>
                          void openForm(
                            "Edit artikel edukasi",
                            <ArticleDialog
                              article={a}
                              saving={save.isPending}
                              onClose={() => SweetAlert.close()}
                              onSave={(value) => save.mutate(value)}
                            />,
                          )
                        }
                      >
                        <FiEdit2 />
                      </button>
                      <button
                        className="icon-button danger-icon"
                        aria-label="Hapus artikel"
                        onClick={async () => {
                          if (
                            await alerts.confirmDelete(
                              `Hapus artikel “${a.title}”?`,
                            )
                          )
                            remove.mutate(a.id);
                        }}
                      >
                        <FiTrash2 />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
              {!articles.isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    Belum ada artikel sesuai pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
function ArticleDialog({
  article,
  saving,
  onClose,
  onSave,
}: {
  article: Article | null;
  saving: boolean;
  onClose: () => void;
  onSave: (value: Omit<Article, "id"> & { id?: string }) => void;
}) {
  const [title, setTitle] = useState(article?.title ?? "");
  const [disease, setDisease] = useState(article?.disease_name ?? "");
  const [category, setCategory] = useState(
    article?.category ?? "Respirasi & Pulmonologi",
  );
  const [summary, setSummary] = useState(article?.summary ?? "");
  const [source, setSource] = useState(article?.source_name ?? "");
  const [url, setUrl] = useState(article?.source_url ?? "");
  const [published, setPublished] = useState(article?.is_published ?? false);
  const [minutes, setMinutes] = useState(article?.read_time_minutes ?? 5);
  const [videoUrl, setVideoUrl] = useState(article?.video_url ?? "");
  const [videoPath, setVideoPath] = useState("");
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [videoDecision, setVideoDecision] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const isExternalVideo = /(?:youtube\.com|youtu\.be|vimeo\.com)/i.test(videoUrl);
  const education = readEducationSection(article?.section_education);
  const prevention = readPreventionSection(article?.section_prevention);
  const [definition, setDefinition] = useState(education.definition);
  const [causes, setCauses] = useState(listToLines(education.causes));
  const [riskFactors, setRiskFactors] = useState(
    listToLines(education.riskFactors),
  );
  const [primarySymptoms, setPrimarySymptoms] = useState(
    listToLines(education.primarySymptoms),
  );
  const [additionalSymptoms, setAdditionalSymptoms] = useState(
    listToLines(education.additionalSymptoms),
  );
  const [complications, setComplications] = useState(
    listToLines(education.complications),
  );
  const [additionalContent, setAdditionalContent] = useState(
    listToLines(education.additionalContent),
  );
  const [lifestyleRecommendations, setLifestyleRecommendations] = useState(
    listToLines(prevention.lifestyleRecommendations),
  );
  const [dietRecommended, setDietRecommended] = useState(
    listToLines(prevention.dietRecommended),
  );
  const [dietLimitOrAvoid, setDietLimitOrAvoid] = useState(
    listToLines(prevention.dietLimitOrAvoid),
  );
  const [physicalActivity, setPhysicalActivity] = useState(
    listToLines(prevention.physicalActivity),
  );
  const [routineMonitoring, setRoutineMonitoring] = useState(
    listToLines(prevention.routineMonitoring),
  );
  const handleVideo = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setUploadError("Pilih file video yang valid.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setUploadError("Ukuran video maksimal 50 MB.");
      return;
    }
    setUploading(true);
    setUploadError("");
    setVideoProgress(0);
    try {
      if (videoPath) {
        await discardEducationVideo(videoPath);
        setVideoPath("");
      }
      const uploaded = await uploadEducationVideo(file, setVideoProgress);
      setVideoUrl(uploaded.url);
      setVideoPath(uploaded.path);
      setVideoDecision(true);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Unggahan video gagal.",
      );
    } finally {
      setUploading(false);
    }
  };
  const handleVideoUrlChange = (value: string) => {
    setVideoUrl(value);
    setVideoDecision(false);
    setVideoProgress(null);
    setUploadError("");
    if (videoPath) {
      const uploadedPath = videoPath;
      setVideoPath("");
      void discardEducationVideo(uploadedPath).catch((error) => {
        setUploadError(error instanceof Error ? error.message : "Video lama gagal dibuang dari penyimpanan.");
      });
    }
  };
  const discardVideo = async () => {
    if (videoPath) {
      try {
        await discardEducationVideo(videoPath);
      } catch (error) {
        setUploadError(error instanceof Error ? error.message : "Video gagal dibuang dari penyimpanan.");
        return false;
      }
    }
    setVideoPath("");
    setVideoUrl("");
    setVideoProgress(null);
    setVideoDecision(false);
    setUploadError("");
    return true;
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...(article ? { id: article.id } : {}),
      title,
      disease_name: disease,
      category,
      summary: summary || null,
      source_name: source || null,
      source_url: url || null,
      is_published: published,
      read_time_minutes: minutes,
      video_url: videoUrl || null,
      section_education: writeEducationSection({
        definition,
        causes: linesToList(causes),
        riskFactors: linesToList(riskFactors),
        primarySymptoms: linesToList(primarySymptoms),
        additionalSymptoms: linesToList(additionalSymptoms),
        complications: linesToList(complications),
        additionalContent: linesToList(additionalContent),
      }),
      section_prevention: writePreventionSection({
        lifestyleRecommendations: linesToList(lifestyleRecommendations),
        dietRecommended: linesToList(dietRecommended),
        dietLimitOrAvoid: linesToList(dietLimitOrAvoid),
        physicalActivity: linesToList(physicalActivity),
        routineMonitoring: linesToList(routineMonitoring),
      }),
    });
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        className="edit-dialog wide-dialog"
        role="dialog"
        aria-modal="true"
      >
        <div className="dialog-head">
          <div>
            <span className="eyebrow">KONTEN EDUKASI</span>
            <h2>{article ? "Edit artikel" : "Artikel baru"}</h2>
          </div>
          <button className="icon-button" onClick={onClose}>
            <FiX />
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            Judul artikel
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="form-two">
            <label>
              Penyakit terkait
              <input
                required
                value={disease}
                onChange={(e) => setDisease(e.target.value)}
              />
            </label>
            <label>
              Kategori
              <input
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
          </div>
          <label>
            Ringkasan
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>
          <div className="form-two">
            <label>
              Nama jurnal / sumber
              <input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Contoh: WHO, 2024"
              />
            </label>
            <label>
              URL referensi
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://…"
              />
            </label>
          </div>
          {url && (
            <div className="qr-preview">
              <div>
                <strong>QR referensi</strong>
                <small>QR akan membuka URL jurnal yang disimpan.</small>
              </div>
              <img
                alt="QR code jurnal"
                src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(url)}`}
              />
            </div>
          )}
          <label>
            URL video edukasi
            <input
              type="url"
              value={videoUrl && !videoPath ? videoUrl : ""}
              onChange={(event) => handleVideoUrlChange(event.target.value)}
              placeholder="https://youtube.com/... atau https://.../video.mp4"
              disabled={uploading}
            />
            <small>Tempel tautan YouTube, Vimeo, atau URL video langsung.</small>
          </label>
          <label className="video-upload-label">
            <span>Atau unggah video dari laptop</span>
            <span className="video-picker">
              <FiUploadCloud /> Pilih video dari laptop
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/x-m4v,video/webm"
                disabled={uploading}
                onChange={(event) => {
                  void handleVideo(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </span>
            <small>MP4, MOV atau WebM · maksimal 50 MB</small>
          </label>
          {uploadError && (
            <div className="upload-error" role="alert">
              {uploadError}
            </div>
          )}
          {videoProgress !== null && (
            <div className="upload-progress">
              <div>
                <span>
                  {uploading ? "Mengunggah video…" : "Video terunggah"}
                </span>
                <strong>{videoProgress}%</strong>
              </div>
              <progress max="100" value={videoProgress} />
            </div>
          )}
          {videoUrl && (
            <div className="uploaded-video">
              {isExternalVideo ? (
                <a className="video-url-preview" href={videoUrl} target="_blank" rel="noreferrer">
                  Buka video untuk memastikan tautannya benar
                </a>
              ) : (
                <video src={videoUrl} controls preload="metadata" />
              )}
              <div>
                <span>
                  {videoDecision
                    ? "Video terunggah. Simpan bersama artikel?"
                    : "Video siap disimpan bersama artikel"}
                </span>
                {videoDecision && (
                  <div className="video-decision">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => void discardVideo()}
                    >
                      Tidak, buang
                    </button>
                    <button
                      type="button"
                      className="primary"
                      onClick={() => setVideoDecision(false)}
                    >
                      Ya, simpan video
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void discardVideo()}
                >
                  Buang video
                </button>
              </div>
            </div>
          )}
          <fieldset className="education-section-form">
            <legend>Bagian 1: Edukasi Penyakit</legend>
            <p>
              Isi sesuai referensi yang ditinjau tenaga kesehatan. Setiap baris
              menjadi satu poin pada tampilan pasien.
            </p>
            <label>
              Pengertian
              <textarea
                rows={3}
                value={definition}
                onChange={(event) => setDefinition(event.target.value)}
                placeholder="Jelaskan pengertian penyakit"
              />
            </label>
            <div className="form-two">
              <label>
                Penyebab · satu poin per baris
                <textarea
                  rows={3}
                  value={causes}
                  onChange={(event) => setCauses(event.target.value)}
                  placeholder="Penyebab pertama&#10;Penyebab berikutnya"
                />
              </label>
              <label>
                Faktor risiko · satu poin per baris
                <textarea
                  rows={3}
                  value={riskFactors}
                  onChange={(event) => setRiskFactors(event.target.value)}
                  placeholder="Faktor risiko pertama&#10;Faktor risiko berikutnya"
                />
              </label>
            </div>
            <div className="form-two">
              <label>
                Tanda dan gejala utama · satu poin per baris
                <textarea
                  rows={3}
                  value={primarySymptoms}
                  onChange={(event) => setPrimarySymptoms(event.target.value)}
                  placeholder="Gejala utama pertama&#10;Gejala utama berikutnya"
                />
              </label>
              <label>
                Gejala lanjutan · satu poin per baris
                <textarea
                  rows={3}
                  value={additionalSymptoms}
                  onChange={(event) =>
                    setAdditionalSymptoms(event.target.value)
                  }
                  placeholder="Gejala lanjutan pertama&#10;Gejala lanjutan berikutnya"
                />
              </label>
            </div>
            <label>
              Komplikasi · satu poin per baris
              <textarea
                rows={3}
                value={complications}
                onChange={(event) => setComplications(event.target.value)}
                placeholder="Komplikasi pertama&#10;Komplikasi berikutnya"
              />
            </label>
            <label>
              Informasi edukasi tambahan · satu poin per baris
              <textarea
                rows={2}
                value={additionalContent}
                onChange={(event) => setAdditionalContent(event.target.value)}
              />
            </label>
          </fieldset>
          <fieldset className="education-section-form">
            <legend>Bagian 2: Pencegahan &amp; Pola Hidup</legend>
            <p>
              Konten disimpan terstruktur dan juga disertakan dalam daftar
              konten untuk menjaga kompatibilitas pembaca pasien yang sudah ada.
            </p>
            <label>
              Anjuran pola hidup berdasarkan bukti · satu poin per baris
              <textarea
                rows={3}
                value={lifestyleRecommendations}
                onChange={(event) =>
                  setLifestyleRecommendations(event.target.value)
                }
                placeholder="Anjuran pertama&#10;Anjuran berikutnya"
              />
            </label>
            <div className="form-two">
              <label>
                Makanan yang dianjurkan · satu poin per baris
                <textarea
                  rows={3}
                  value={dietRecommended}
                  onChange={(event) => setDietRecommended(event.target.value)}
                />
              </label>
              <label>
                Makanan yang perlu dibatasi atau dihindari · satu poin per baris
                <textarea
                  rows={3}
                  value={dietLimitOrAvoid}
                  onChange={(event) => setDietLimitOrAvoid(event.target.value)}
                />
              </label>
            </div>
            <label>
              Aktivitas fisik yang perlu diperhatikan · satu poin per baris
              <textarea
                rows={3}
                value={physicalActivity}
                onChange={(event) => setPhysicalActivity(event.target.value)}
              />
            </label>
            <label>
              Pemeriksaan dan pemantauan rutin · satu poin per baris
              <textarea
                rows={3}
                value={routineMonitoring}
                onChange={(event) => setRoutineMonitoring(event.target.value)}
              />
            </label>
          </fieldset>
          <div className="form-two">
            <label>
              Estimasi baca (menit)
              <input
                type="number"
                min={1}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
              />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
              />{" "}
              Publikasikan artikel
            </label>
          </div>
          <div className="dialog-actions">
            <button
              type="button"
              className="secondary"
              disabled={uploading}
              onClick={() => {
                void discardVideo().then((discarded) => {
                  if (discarded) onClose();
                });
              }}
            >
              Batal
            </button>
            <button
              className="primary"
              disabled={saving || uploading || videoDecision}
            >
              {saving ? "Menyimpan…" : "Simpan artikel"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
