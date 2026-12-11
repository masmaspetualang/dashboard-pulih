import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiTrash2 } from "react-icons/fi";
import { supabase } from "../../lib/supabase";
import { alerts } from "../../lib/alerts";

const pageSize = 20;
type Attempt = {
  id: string;
  quiz_id: string;
  patient_id: string;
  correct_answers: number;
  total_questions: number;
  score_percent: number;
  score_category: string;
  submitted_at: string;
};
type ProfileName = { id: string; full_name: string; email: string };
type QuizName = { id: string; title: string };

export function QuizResults() {
  const queryClient = useQueryClient();
  const results = useQuery({
    queryKey: ["quiz-results"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error, count } = await supabase!
        .from("quiz_attempts")
        .select(
          "id,quiz_id,patient_id,correct_answers,total_questions,score_percent,score_category,submitted_at",
          { count: "exact" },
        )
        .order("submitted_at", { ascending: false })
        .range(0, pageSize - 1);
      if (error) throw error;
      const attempts = (data ?? []) as Attempt[];
      const patientIds = [...new Set(attempts.map((item) => item.patient_id))];
      const quizIds = [...new Set(attempts.map((item) => item.quiz_id))];
      const [patients, quizzes] = await Promise.all([
        patientIds.length
          ? supabase!
              .from("profiles")
              .select("id,full_name,email")
              .in("id", patientIds)
          : Promise.resolve({ data: [], error: null }),
        quizIds.length
          ? supabase!.from("quizzes").select("id,title").in("id", quizIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (patients.error) throw patients.error;
      if (quizzes.error) throw quizzes.error;
      return {
        attempts,
        count: count ?? 0,
        patientNames: new Map(
          ((patients.data ?? []) as ProfileName[]).map((item) => [
            item.id,
            item,
          ]),
        ),
        quizNames: new Map(
          ((quizzes.data ?? []) as QuizName[]).map((item) => [
            item.id,
            item.title,
          ]),
        ),
      };
    },
  });
  const deleteAttempt = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase!.from("quiz_attempts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      void alerts.success("Hasil kuis dihapus.");
      await queryClient.invalidateQueries({ queryKey: ["quiz-results"] });
    },
    onError: (error: Error) => void alerts.error(error),
  });
  const deleteAllAttempts = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase!.rpc("admin_delete_all_quiz_attempts");
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: async (count) => {
      void alerts.success(`${count} hasil kuis berhasil dihapus.`);
      await queryClient.invalidateQueries({ queryKey: ["quiz-results"] });
    },
    onError: (error: Error) => void alerts.error(error),
  });

  return (
    <section className="panel table-panel">
      <div className="table-toolbar">
        <div>
          <h2>Hasil kuis pasien</h2>
          <p>
            {results.data?.count ?? 0} percobaan tersimpan · menampilkan 20
            terbaru.
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={!results.data?.count || deleteAllAttempts.isPending}
          onClick={async () => {
            if (
              await alerts.confirmDelete(
                `Semua ${results.data?.count ?? 0} hasil kuis akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
              )
            )
              deleteAllAttempts.mutate();
          }}
        >
          <FiTrash2 /> {deleteAllAttempts.isPending ? "Menghapus…" : "Hapus semua"}
        </button>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>PASIEN</th>
              <th>KUIS</th>
              <th>SKOR</th>
              <th>JAWABAN BENAR</th>
              <th>KATEGORI</th>
              <th>WAKTU</th>
              <th>AKSI</th>
            </tr>
          </thead>
          <tbody>
            {results.isLoading ? (
              <tr>
                <td colSpan={7}>
                  <div className="table-loading">
                    <span className="spinner" />
                    Memuat hasil…
                  </div>
                </td>
              </tr>
            ) : results.isError ? (
              <tr>
                <td colSpan={7} className="table-error">
                  {(results.error as Error).message}. Jalankan migration hasil
                  kuis.
                </td>
              </tr>
            ) : (
              results.data?.attempts.map((attempt) => {
                const patient = results.data!.patientNames.get(
                  attempt.patient_id,
                );
                return (
                  <tr key={attempt.id}>
                    <td>
                      <strong>
                        {patient?.full_name ?? "Pasien tidak ditemukan"}
                      </strong>
                      <small className="cell-sub">
                        {patient?.email ?? attempt.patient_id}
                      </small>
                    </td>
                    <td>
                      {results.data!.quizNames.get(attempt.quiz_id) ??
                        "Kuis dihapus"}
                    </td>
                    <td>
                      <strong>
                        {Number(attempt.score_percent).toFixed(2)}%
                      </strong>
                    </td>
                    <td>
                      {attempt.correct_answers} / {attempt.total_questions}
                    </td>
                    <td>
                      <span className="status-pill">
                        {attempt.score_category}
                      </span>
                    </td>
                    <td>
                      {new Intl.DateTimeFormat("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(attempt.submitted_at))}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-button danger-icon"
                        aria-label="Hapus hasil kuis"
                        title="Hapus hasil kuis"
                        disabled={deleteAttempt.isPending}
                        onClick={async () => {
                          if (await alerts.confirmDelete("Hasil percobaan kuis pasien ini akan dihapus permanen."))
                            deleteAttempt.mutate(attempt.id);
                        }}
                      >
                        <FiTrash2 />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
            {!results.isLoading &&
              !results.isError &&
              !results.data?.attempts.length && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    Belum ada hasil. Hasil muncul setelah pasien menyelesaikan
                    kuis melalui aplikasi.
                  </td>
                </tr>
              )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
