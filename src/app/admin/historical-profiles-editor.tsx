"use client";

import {
  maxHistoricalProfiles,
  type HistoricalProfile,
  type HistoricalProfileRole,
  type HistoricalProfileVerification,
} from "@/modules/traditions/profiles";
import type { Media } from "./client";

const roleLabels: Record<HistoricalProfileRole, string> = {
  COMMAND: "Chỉ huy",
  POLITICAL: "Công tác chính trị",
};

function normalizeOrder(items: HistoricalProfile[]): HistoricalProfile[] {
  const counts: Record<HistoricalProfileRole, number> = { COMMAND: 0, POLITICAL: 0 };
  const ordered = [
    ...items.filter(p => p.role === "COMMAND").sort((a, b) => a.sortOrder - b.sortOrder),
    ...items.filter(p => p.role === "POLITICAL").sort((a, b) => a.sortOrder - b.sortOrder),
  ];
  return ordered.map(item => ({
    ...item,
    sortOrder: counts[item.role]++,
  }));
}

export function HistoricalProfilesEditor({
  profiles,
  media,
  update,
}: {
  profiles: HistoricalProfile[];
  media: Media[];
  update: (next: HistoricalProfile[]) => void;
}) {
  const readyImages = media.filter(m => m.status === "READY" && m.type === "IMAGE");

  function add(role: HistoricalProfileRole) {
    if (profiles.length >= maxHistoricalProfiles) return;
    const normalized = normalizeOrder(profiles);
    const sortOrder = normalized.filter(p => p.role === role).length;
    update([
      ...normalized,
      {
        id: crypto.randomUUID(),
        role,
        title: "",
        name: "",
        period: "",
        verification: "provisional",
        note: "",
        source: "",
        sortOrder,
        mediaId: null,
      },
    ]);
  }

  function edit(id: string, fields: Partial<HistoricalProfile>) {
    const next = profiles.map(item => (item.id === id ? { ...item, ...fields } : item));
    update(fields.role ? normalizeOrder(next) : next);
  }

  function move(role: HistoricalProfileRole, indexInGroup: number, delta: number) {
    const group = profiles.filter(p => p.role === role).sort((a, b) => a.sortOrder - b.sortOrder);
    const target = indexInGroup + delta;
    if (target < 0 || target >= group.length) return;
    const swapped = [...group];
    const [moved] = swapped.splice(indexInGroup, 1);
    swapped.splice(target, 0, moved);
    const reorderedGroup = swapped.map((item, sortOrder) => ({ ...item, sortOrder }));
    const others = profiles.filter(p => p.role !== role);
    update(role === "COMMAND" ? [...reorderedGroup, ...others] : [...others, ...reorderedGroup]);
  }

  function remove(id: string, name: string) {
    if (!window.confirm("Xóa hồ sơ “" + (name || "chưa đặt tên") + "” khỏi danh sách?")) return;
    update(normalizeOrder(profiles.filter(item => item.id !== id)));
  }

  return (
    <fieldset>
      <legend>Lãnh đạo qua các thời kỳ (tối đa {maxHistoricalProfiles} mục)</legend>
      <p className="hint">
        Chỉ nhập hồ sơ lịch sử giáo dục đã công bố kèm nguồn HTTPS. Không lưu thông tin liên hệ, địa chỉ cá nhân hoặc hoạt động đương nhiệm.
      </p>
      {(["COMMAND", "POLITICAL"] as const).map(role => {
        const group = profiles.filter(p => p.role === role).sort((a, b) => a.sortOrder - b.sortOrder);
        return (
          <div key={role} className="profileGroupEditor">
            <div className="bar">
              <h3>{roleLabels[role]} ({group.length})</h3>
              <button type="button" disabled={profiles.length >= maxHistoricalProfiles} onClick={() => add(role)}>
                ＋ Thêm {roleLabels[role]}
              </button>
            </div>
            {group.length === 0 && <p className="hint">Chưa có hồ sơ trong nhóm này.</p>}
            {group.map((profile, i) => (
              <div className="point" key={profile.id}>
                <div className="bar">
                  <strong>{roleLabels[role]} {i + 1}</strong>
                  <div className="buttons">
                    <button type="button" disabled={!i} onClick={() => move(role, i, -1)}>↑ Lên</button>
                    <button type="button" disabled={i === group.length - 1} onClick={() => move(role, i, 1)}>↓ Xuống</button>
                  </div>
                </div>
                <label>Nhóm vai trò *
                  <select value={profile.role} onChange={e => edit(profile.id, { role: e.target.value as HistoricalProfileRole })}>
                    <option value="COMMAND">Chỉ huy (COMMAND)</option>
                    <option value="POLITICAL">Công tác chính trị (POLITICAL)</option>
                  </select>
                </label>
                <label>Nhãn chức vụ ngắn *
                  <input required maxLength={120} value={profile.title} placeholder="Ví dụ: Chỉ huy trưởng"
                    onChange={e => edit(profile.id, { title: e.target.value })} />
                </label>
                <label>Tên hiển thị *
                  <input required maxLength={160} value={profile.name} placeholder="Nhân vật lịch sử mẫu A"
                    onChange={e => edit(profile.id, { name: e.target.value })} />
                </label>
                <label>Khoảng thời gian *
                  <input required maxLength={100} value={profile.period} placeholder="Ví dụ: 1960–1965 hoặc chưa rõ"
                    onChange={e => edit(profile.id, { period: e.target.value })} />
                </label>
                <label>Mức độ xác minh *
                  <select value={profile.verification}
                    onChange={e => edit(profile.id, { verification: e.target.value as HistoricalProfileVerification })}>
                    <option value="verified">Đã xác minh</option>
                    <option value="provisional">Chưa đủ đối chiếu (provisional)</option>
                  </select>
                </label>
                <label>Ghi chú ngắn
                  <textarea rows={2} maxLength={500} value={profile.note}
                    onChange={e => edit(profile.id, { note: e.target.value })} />
                </label>
                <label>Nguồn HTTPS bắt buộc *
                  <input required type="url" maxLength={2048} value={profile.source} placeholder="https://..."
                    onChange={e => edit(profile.id, { source: e.target.value })} />
                </label>
                <label>Ảnh chân dung (tùy chọn · chỉ ảnh READY của bài này)
                  <select value={profile.mediaId ?? ""} onChange={e => edit(profile.id, { mediaId: e.target.value || null })}>
                    <option value="">Không chọn ảnh</option>
                    {readyImages.map(img => (
                      <option key={img.id} value={img.id}>
                        {img.altText || img.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="danger" onClick={() => remove(profile.id, profile.name)}>
                  Xóa hồ sơ
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </fieldset>
  );
}
