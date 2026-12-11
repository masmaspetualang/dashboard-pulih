import { useEffect, useState } from "react";
import type React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiEdit2, FiPlus, FiSearch, FiTrash2, FiX } from "react-icons/fi";
import { alerts } from "../../lib/alerts";
import { supabase } from "../../lib/supabase";
import { SweetAlert, openForm } from "../../lib/sweetAlert";
import type { Medicine } from "../../types/models";

type MedicationForm = {
  id?: string;
  patient_id: string;
  name: string;
  schedule_times: string[];
  patient_effect: string | null;
};

type PatientOption = { id: string; full_name: string };

export function MedicinesPage() {
  const [patient, setPatient] = useState("");
  const [term, setTerm] = useState("");
  const qc = useQueryClient();
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("dashboard-medication-updates")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "medications" },
        () => void qc.invalidateQueries({ queryKey: ["medicines-admin"] }),
      )
      .subscribe();
    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [qc]);
  const patients = useQuery({
    queryKey: ["patient-options"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("profiles")
        .select("id,full_name")
        .eq("role", "patient")
        .order("full_name")
        .limit(500);
      if (error) throw error;
      return data as PatientOption[];
    },
  });
  const medicines = useQuery({
    queryKey: ["medicines-admin", patient],
    enabled: !!supabase,
    queryFn: async () => {
      let query = supabase!
        .from("medications")
        .select(
          "id,patient_id,name,dosage,concentration,form,frequency,schedule_times,instructions,start_date,end_date,current_stock,total_stock,notes,patient_effect",
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (patient) query = query.eq("patient_id", patient);
      const { data, error } = await query;
      if (error) throw error;
      return data as Medicine[];
    },
  });
  const save = useMutation({
    mutationFn: async (value: MedicationForm) => {
      const legacyFields = {
        dosage: "",
        form: "Obat",
        frequency: `${value.schedule_times.length} kali sehari`,
      };
      const result = value.id
        ? await supabase!
            .from("medications")
            .update({
              name: value.name,
              schedule_times: value.schedule_times,
              frequency: legacyFields.frequency,
              patient_effect: value.patient_effect,
            })
            .eq("id", value.id)
        : await supabase!.from("medications").insert({
            patient_id: value.patient_id,
            name: value.name,
            schedule_times: value.schedule_times,
            patient_effect: value.patient_effect,
            ...legacyFields,
          });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      SweetAlert.close();
      void alerts.success("Data obat berhasil disimpan.");
      await qc.invalidateQueries({ queryKey: ["medicines-admin"] });
    },
    onError: (error: Error) => void alerts.error(error),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase!
        .from("medications")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      void alerts.success("Data obat berhasil dihapus.");
      await qc.invalidateQueries({ queryKey: ["medicines-admin"] });
    },
    onError: (error: Error) => void alerts.error(error),
  });

  const people = new Map(
    (patients.data ?? []).map((item) => [item.id, item.full_name]),
  );
  const rows = (medicines.data ?? []).filter((item) =>
    item.name.toLowerCase().includes(term.toLowerCase()),
  );
  const openMedicationForm = (medicine: Medicine | null) =>
    void openForm(
      medicine ? "Edit obat pasien" : "Tambah obat pasien",
      <MedicineDialog
        patients={patients.data ?? []}
        medicine={medicine}
        saving={save.isPending}
        onClose={() => SweetAlert.close()}
        onSave={(value) => save.mutate(value)}
      />,
    );

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PENDAMPINGAN PASIEN</div>
          <h1>Obat & pasien</h1>
          <p>Kelola nama obat, waktu konsumsi, dan laporan efek dari pasien.</p>
        </div>
        <button className="primary" onClick={() => openMedicationForm(null)}>
          <FiPlus /> Obat baru
        </button>
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Obat pasien</h2>
            <p>
              Efek penggunaan dapat dilaporkan pasien setelah beberapa hari.
            </p>
          </div>
          <div className="table-controls">
            <label className="table-search">
              <FiSearch />
              <input
                placeholder="Cari nama obat"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
              />
            </label>
            <select
              aria-label="Pilih pasien"
              value={patient}
              onChange={(event) => setPatient(event.target.value)}
            >
              <option value="">Semua pasien</option>
              {patients.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PASIEN</th>
                <th>NAMA OBAT</th>
                <th>WAKTU KONSUMSI</th>
                <th>LAPORAN EFEK PASIEN</th>
                <th>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {medicines.isLoading ? (
                <tr>
                  <td colSpan={5}>
                    <div className="table-loading">
                      <span className="spinner" /> Memuat data obat…
                    </div>
                  </td>
                </tr>
              ) : medicines.isError ? (
                <tr>
                  <td colSpan={5} className="table-error">
                    {(medicines.error as Error).message}
                  </td>
                </tr>
              ) : (
                rows.map((medicine) => (
                  <tr key={medicine.id}>
                    <td>{people.get(medicine.patient_id) ?? "Pasien"}</td>
                    <td>
                      <strong>{medicine.name}</strong>
                    </td>
                    <td>
                      {medicine.schedule_times?.join(", ") || "Belum diatur"}
                    </td>
                    <td className="patient-effect-cell">
                      {medicine.patient_effect?.trim() || (
                        <span className="muted">Belum dilaporkan</span>
                      )}
                    </td>
                    <td>
                      <div className="table-action-group">
                      <button
                        className="icon-button"
                        aria-label={`Edit obat ${medicine.name}`}
                        onClick={() => openMedicationForm(medicine)}
                      >
                        <FiEdit2 />
                      </button>
                      <button
                        className="icon-button danger-icon"
                        aria-label={`Hapus obat ${medicine.name}`}
                        onClick={async () => {
                          if (
                            await alerts.confirmDelete(
                              `Hapus obat ${medicine.name}?`,
                            )
                          )
                            remove.mutate(medicine.id);
                        }}
                      >
                        <FiTrash2 />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
              {!medicines.isLoading &&
                !medicines.isError &&
                rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      Belum ada data obat.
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

function MedicineDialog({
  patients,
  medicine,
  saving,
  onClose,
  onSave,
}: {
  patients: PatientOption[];
  medicine: Medicine | null;
  saving: boolean;
  onClose: () => void;
  onSave: (value: MedicationForm) => void;
}) {
  const [patient, setPatient] = useState(medicine?.patient_id ?? "");
  const [name, setName] = useState(medicine?.name ?? "");
  const [times, setTimes] = useState<string[]>(
    medicine?.schedule_times?.length ? [...medicine.schedule_times].sort() : ["08:00"],
  );
  const [timeInput, setTimeInput] = useState("08:00");
  const [effect, setEffect] = useState(medicine?.patient_effect ?? "");

  const addTime = () => {
    if (!timeInput) {
      void alerts.error(new Error("Pilih waktu konsumsi obat terlebih dahulu."));
      return;
    }
    setTimes((current) => [...new Set([...current, timeInput])].sort());
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const scheduleTimes = [...new Set(times)].sort();
    const isValidTime = (time: string) =>
      /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
    if (
      scheduleTimes.length === 0 ||
      scheduleTimes.some((time) => !isValidTime(time))
    ) {
      void alerts.error(
        new Error(
          "Isi waktu konsumsi dengan format HH:mm, satu waktu per baris.",
        ),
      );
      return;
    }
    onSave({
      ...(medicine ? { id: medicine.id } : {}),
      patient_id: patient,
      name: name.trim(),
      schedule_times: [...new Set(scheduleTimes)],
      patient_effect: effect.trim() || null,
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
            <span className="eyebrow">JADWAL OBAT PASIEN</span>
            <h2>{medicine ? "Edit obat" : "Obat baru"}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Tutup"
            onClick={onClose}
          >
            <FiX />
          </button>
        </div>
        <p>
          Atur nama dan jadwal konsumsi. Pasien dapat melaporkan efek setelah
          penggunaan beberapa hari.
        </p>
        <form onSubmit={submit}>
          <label>
            Pasien
            <select
              required
              value={patient}
              onChange={(event) => setPatient(event.target.value)}
            >
              <option value="">Pilih pasien</option>
              {patients.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nama obat
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Waktu konsumsi obat
            <div className="schedule-time-controls">
              <input
                type="time"
                step={60}
                value={timeInput}
                onChange={(event) => setTimeInput(event.target.value)}
                aria-label="Pilih waktu konsumsi obat"
              />
              <button type="button" className="secondary" onClick={addTime}>
                <FiPlus /> Tambah waktu
              </button>
            </div>
            <div className="schedule-time-list" aria-live="polite">
              {times.map((time) => (
                <span className="schedule-time-chip" key={time}>
                  {time}
                  <button
                    type="button"
                    aria-label={`Hapus waktu ${time}`}
                    onClick={() => setTimes((current) => current.filter((item) => item !== time))}
                  >
                    <FiX />
                  </button>
                </span>
              ))}
            </div>
          </label>
          <label>
            Efek penggunaan obat yang dilaporkan pasien
            <textarea
              rows={3}
              value={effect}
              onChange={(event) => setEffect(event.target.value)}
              placeholder="Diisi setelah pasien menggunakan obat beberapa hari"
            />
          </label>
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Batal
            </button>
            <button className="primary" disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan obat"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
