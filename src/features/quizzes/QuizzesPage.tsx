import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiClipboard, FiEdit2, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import { alerts } from "../../lib/alerts";
import { supabase } from "../../lib/supabase";
import type { Quiz, QuizQuestion } from "../../types/models";
import { SweetAlert, openForm } from "../../lib/sweetAlert";
import { QuizResults } from "./QuizResults";
type Question = QuizQuestion;
export function QuizzesPage() {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [viewResults, setViewResults] = useState(false);
  const qc = useQueryClient();
  const quizzes = useQuery({
    queryKey: ["quizzes"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("quizzes")
        .select(
          "id,title,description,is_published,created_at,quiz_questions(id,quiz_id,position,question,options,quiz_answer_keys(answer_key))",
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []).map((q) => ({
        ...q,
        quiz_questions: q.quiz_questions.map(
          (item: {
            id: string;
            quiz_id: string;
            position: number;
            question: string;
            options: Question["options"];
            quiz_answer_keys: { answer_key: Question["answer_key"] }[];
          }) => ({
            ...item,
            answer_key: item.quiz_answer_keys[0]?.answer_key ?? "A",
          }),
        ),
      })) as Quiz[];
    },
  });
  const saveQuiz = useMutation({
    mutationFn: async (v: {
      id?: string;
      title: string;
      description: string | null;
      is_published: boolean;
    }) => {
      const { id, ...body } = v;
      if (id) {
        const r = await supabase!.from("quizzes").update(body).eq("id", id);
        if (r.error) throw r.error;
        return id;
      }
      const r = await supabase!
        .from("quizzes")
        .insert({
          ...body,
          created_by: (await supabase!.auth.getUser()).data.user?.id,
        })
        .select("id")
        .single();
      if (r.error) throw r.error;
      return r.data.id;
    },
    onSuccess: async (id) => {
      SweetAlert.close();
      void alerts.success("Kuis disimpan.");
      await qc.invalidateQueries({ queryKey: ["quizzes"] });
      const fresh = qc
        .getQueryData<Quiz[]>(["quizzes"])
        ?.find((q) => q.id === id);
      if (fresh) setQuiz(fresh);
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const deleteQuiz = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase!.from("quizzes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      void alerts.success("Kuis dihapus.");
      setQuiz(null);
      await qc.invalidateQueries({ queryKey: ["quizzes"] });
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const refreshSelectedQuiz = async () => {
    await qc.invalidateQueries({ queryKey: ["quizzes"] });
    const updated = qc
      .getQueryData<Quiz[]>(["quizzes"])
      ?.find((q) => q.id === quiz?.id);
    if (updated) setQuiz(updated);
  };
  const saveQuestion = useMutation({
    mutationFn: async (v: Omit<Question, "id"> & { id?: string }) => {
      const { id, answer_key, ...body } = v;
      let questionId = id;
      if (id) {
        const r = await supabase!
          .from("quiz_questions")
          .update(body)
          .eq("id", id);
        if (r.error) throw r.error;
      } else {
        const r = await supabase!
          .from("quiz_questions")
          .insert(body)
          .select("id")
          .single();
        if (r.error) throw r.error;
        questionId = r.data.id;
      }
      const answer = await supabase!
        .from("quiz_answer_keys")
        .upsert(
          { question_id: questionId!, answer_key },
          { onConflict: "question_id" },
        );
      if (answer.error) throw answer.error;
    },
    onSuccess: async () => {
      SweetAlert.close();
      void alerts.success("Pertanyaan disimpan.");
      await refreshSelectedQuiz();
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const deleteQuestion = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase!
        .from("quiz_questions")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      void alerts.success("Pertanyaan dihapus.");
      await refreshSelectedQuiz();
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const openQuestion = (question: Question, index: number) =>
    void openForm(
      question.id ? "Edit pertanyaan" : "Pertanyaan baru",
      <QuestionCard
        question={question}
        index={index}
        onSave={(value) => saveQuestion.mutate(value)}
        onDelete={async () => {
          if (await alerts.confirmDelete("Hapus pertanyaan ini?"))
            deleteQuestion.mutate(question.id);
        }}
        onClose={() => SweetAlert.close()}
        saving={saveQuestion.isPending}
      />,
    );
  const openQuiz = (existing?: Quiz) =>
    void openForm(
      existing ? "Edit kuis" : "Kuis baru",
      <QuizDialog
        quiz={existing ?? null}
        saving={saveQuiz.isPending}
        onClose={() => SweetAlert.close()}
        onSave={(value) => saveQuiz.mutate({ ...(existing ? { id: existing.id } : {}), ...value })}
      />,
    );
  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PENILAIAN EDUKASI</div>
          <h1>Kuis pilihan ganda</h1>
          <p>
            Susun pertanyaan, pilihan A–D, dan kunci jawaban untuk aplikasi
            Pulih.
          </p>
        </div>
        {!viewResults && (
          <button
            className="primary"
            onClick={() => openQuiz()}
          >
            <FiPlus /> Kuis baru
          </button>
        )}
      </div>
      <div
        className="segmented-control"
        role="tablist"
        aria-label="Tampilan kuis"
      >
        <button
          className={!viewResults ? "active" : ""}
          onClick={() => {
            setViewResults(false);
            setQuiz(null);
          }}
        >
          Bank kuis
        </button>
        <button
          className={viewResults ? "active" : ""}
          onClick={() => {
            setViewResults(true);
            setQuiz(null);
          }}
        >
          Hasil pasien
        </button>
      </div>
      {viewResults ? (
        <QuizResults />
      ) : (
        <>
          <div className="score-info">
            <FiClipboard />
            <span>
              <strong>Panduan skor</strong> · Kurang baik: &lt;40 · Baik: &gt;70
              dan &lt;80 · Sangat baik: ≥80
            </span>
            <small>Rentang 40–70 belum ditentukan.</small>
          </div>
          {quiz ? (
            <section className="panel quiz-editor">
              <div className="quiz-head">
                <div>
                  <button className="text-button" onClick={() => setQuiz(null)}>
                    ‹ Semua kuis
                  </button>
                  <h2>{quiz.title}</h2>
                  <p>{quiz.description}</p>
                </div>
                <div>
                  <span
                    className={`status-pill ${quiz.is_published ? "published" : "draft"}`}
                  >
                    {quiz.is_published ? "Terbit" : "Draft"}
                  </span>
                  <button
                    className="primary"
                    onClick={() =>
                      openQuestion(
                        {
                          id: "",
                          quiz_id: quiz.id,
                          position: quiz.quiz_questions?.length ?? 0,
                          question: "",
                          options: { A: "", B: "", C: "", D: "" },
                          answer_key: "A",
                        },
                        quiz.quiz_questions?.length ?? 0,
                      )
                    }
                  >
                    <FiPlus /> Pertanyaan
                  </button>
                  <button className="secondary" onClick={() => openQuiz(quiz)}>
                    Edit kuis
                  </button>
                </div>
              </div>
              {quiz.quiz_questions
                ?.sort((a, b) => a.position - b.position)
                .map((q, i) => (
                  <div className="question-summary" key={q.id}>
                    <div>
                      <strong>
                        {i + 1}. {q.question || "Pertanyaan belum diisi"}
                      </strong>
                      <small>
                        {Object.entries(q.options)
                          .map(([key, value]) => `${key}. ${value}`)
                          .join(" · ")}
                      </small>
                    </div>
                    <button
                      className="secondary"
                      onClick={() => void openQuestion(q, i)}
                    >
                      Edit pertanyaan
                    </button>
                    <button
                      className="icon-button danger-icon"
                      aria-label="Hapus pertanyaan"
                      onClick={async () => {
                        if (await alerts.confirmDelete("Hapus pertanyaan ini?"))
                          deleteQuestion.mutate(q.id);
                      }}
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                ))}
              {!quiz.quiz_questions?.length && (
                <div className="empty-state">
                  Belum ada pertanyaan. Tambahkan pertanyaan pertama.
                </div>
              )}
            </section>
          ) : (
            <section className="panel table-panel">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>NAMA KUIS</th>
                      <th>PERTANYAAN</th>
                      <th>STATUS</th>
                      <th>DIBUAT</th>
                      <th>AKSI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quizzes.isLoading ? (
                      <tr>
                        <td colSpan={5}>
                          <div className="table-loading">
                            <span className="spinner" />
                            Memuat kuis…
                          </div>
                        </td>
                      </tr>
                    ) : quizzes.isError ? (
                      <tr>
                        <td colSpan={5} className="table-error">
                          {(quizzes.error as Error).message}. Jalankan migration
                          kuis terlebih dahulu.
                        </td>
                      </tr>
                    ) : (
                      quizzes.data?.map((q) => (
                        <tr key={q.id}>
                          <td>
                            <strong>{q.title}</strong>
                            <small className="cell-sub">{q.description}</small>
                          </td>
                          <td>{q.quiz_questions?.length ?? 0} pertanyaan</td>
                          <td>
                            <span
                              className={`status-pill ${q.is_published ? "published" : "draft"}`}
                            >
                              {q.is_published ? "Terbit" : "Draft"}
                            </span>
                          </td>
                          <td>
                            {new Intl.DateTimeFormat("id-ID", {
                              dateStyle: "medium",
                            }).format(new Date(q.created_at))}
                          </td>
                          <td>
                            <div className="table-action-group">
                            <button
                              className="icon-button"
                              aria-label="Edit kuis"
                              title="Edit kuis"
                              onClick={() => openQuiz(q)}
                            >
                              <FiEdit2 />
                            </button>
                            <button
                              className="secondary"
                              aria-label="Kelola pertanyaan"
                              onClick={() => setQuiz(q)}
                            >
                              Pertanyaan
                            </button>
                            <button
                              className="icon-button danger-icon"
                              aria-label="Hapus kuis"
                              onClick={async () => {
                                if (
                                  await alerts.confirmDelete(
                                    `Hapus kuis “${q.title}”?`,
                                  )
                                )
                                  deleteQuiz.mutate(q.id);
                              }}
                            >
                              <FiTrash2 />
                            </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                    {!quizzes.isLoading && !quizzes.data?.length && (
                      <tr>
                        <td colSpan={5} className="empty-state">
                          Belum ada kuis dibuat.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
function QuizDialog({
  quiz,
  saving,
  onClose,
  onSave,
}: {
  quiz: Quiz | null;
  saving: boolean;
  onClose: () => void;
  onSave: (v: {
    title: string;
    description: string | null;
    is_published: boolean;
  }) => void;
}) {
  const [title, setTitle] = useState(quiz?.title ?? "");
  const [description, setDescription] = useState(quiz?.description ?? "");
  const [published, setPublished] = useState(quiz?.is_published ?? false);
  const canPublish = (quiz?.quiz_questions?.length ?? 0) > 0;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="edit-dialog" role="dialog" aria-modal="true">
        <div className="dialog-head">
          <div>
            <span className="eyebrow">BANK SOAL</span>
            <h2>{quiz ? "Edit kuis" : "Kuis baru"}</h2>
          </div>
          <button className="icon-button" onClick={onClose}>
            <FiX />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              title,
              description: description || null,
              is_published: published && canPublish,
            });
          }}
        >
          <label>
            Nama kuis
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Deskripsi
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={published && canPublish}
              disabled={!canPublish}
              onChange={(e) => setPublished(e.target.checked)}
            />{" "}
            Publikasikan kuis
          </label>
          {!canPublish && <p className="form-hint">Tambahkan setidaknya satu pertanyaan sebelum menerbitkan kuis.</p>}
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Batal
            </button>
            <button className="primary" disabled={saving}>
              {saving ? "Menyimpan…" : quiz ? "Simpan perubahan" : "Buat kuis"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
function QuestionCard({
  question,
  index,
  onSave,
  onDelete,
  onClose,
  saving,
}: {
  question: Question;
  index: number;
  onSave: (q: Question) => void;
  onDelete: () => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [text, setText] = useState(question.question);
  const [options, setOptions] = useState(question.options);
  const [answer, setAnswer] = useState(question.answer_key);
  return (
    <article className="question-card">
      <div className="question-top">
        <strong>Pertanyaan {index + 1}</strong>
        <div>
          <button
            type="button"
            className="icon-button danger-icon"
            aria-label="Hapus pertanyaan"
            onClick={onDelete}
          >
            <FiTrash2 />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Tutup form"
            onClick={onClose}
          >
            <FiX />
          </button>
        </div>
      </div>
      <label>
        Pertanyaan
        <textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis pertanyaan…"
        />
      </label>
      <div className="option-grid">
        {(["A", "B", "C", "D"] as const).map((k) => (
          <label key={k}>
            <span>{k}</span>
            <input
              value={options[k] ?? ""}
              onChange={(e) => setOptions({ ...options, [k]: e.target.value })}
              placeholder={`Pilihan ${k}`}
            />
          </label>
        ))}
      </div>
      <div className="question-bottom">
        <label>
          Kunci jawaban
          <select
            value={answer}
            onChange={(e) =>
              setAnswer(e.target.value as Question["answer_key"])
            }
          >
            {(["A", "B", "C", "D"] as const).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="secondary" onClick={onClose}>
          Batal
        </button>
        <button
          className="primary"
          disabled={
            saving ||
            !text.trim() ||
            Object.values(options).some((v) => !v.trim())
          }
          onClick={() =>
            onSave({
              ...question,
              question: text.trim(),
              options,
              answer_key: answer,
            })
          }
        >
          {saving ? "Menyimpan…" : "Simpan pertanyaan"}
        </button>
      </div>
    </article>
  );
}
