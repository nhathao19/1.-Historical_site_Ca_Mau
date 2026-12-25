import type { Article, Placement } from "@/modules/sites/article";
import { Photo } from "@/modules/learning/photo";
import { safeMedia } from "@/modules/learning/catalog";
import type { DraftPoint, Media } from "./client";

type Props = {
  tradition?: boolean; article: Article; media: Media[]; points: DraftPoint[]; update: (value: Article) => void;
};

export function ArticleEditor({ article, media, points, update, tradition }: Props) {
  const { sections, placements } = article;
  const biography = tradition ? "Giới thiệu" : "Tiểu sử di tích";
  const hasBiography = sections.some(s => s.heading.trim().normalize().toLowerCase() === biography.toLowerCase());
  function controls(group: keyof Article, index: number) {
    function move(offset: number) {
      const next = [...article[group]];
      const other = index + offset;
      [next[index], next[other]] = [next[other], next[index]];
      update({ ...article, [group]: next });
    }
    return <div className="buttons">
      <button type="button" disabled={!index} onClick={() => move(-1)}>↑ Lên</button>
      <button type="button" disabled={index === article[group].length - 1} onClick={() => move(1)}>↓ Xuống</button>
    </div>;
  }
  return <>
    <legend>Nội dung bài viết</legend>
    <p className="hint">Để một dòng trống giữa hai đoạn văn.</p>
    {!hasBiography && <button type="button" onClick={() => update({ ...article,
      sections: [{ id: crypto.randomUUID(), heading: biography, body: "" }, ...sections],
    })}>＋ {biography}</button>}
    {sections.map((section, i) => {
      function edit(patch: Partial<typeof section>) {
        update({ ...article, sections: sections.map(s => s.id === section.id ? { ...s, ...patch } : s) });
      }
      return <div className="point storyBlock" key={section.id}>
        <div className="bar"><strong>Phần {i + 1}</strong>{controls("sections", i)}</div>
        <label>Tiêu đề phần<input value={section.heading} maxLength={240} onChange={e => edit({ heading: e.target.value })}/></label>
        <label>Nội dung phần *<textarea required rows={6} value={section.body} onChange={e => edit({ body: e.target.value })}/></label>
        <button className="danger" type="button" onClick={() => {
          if (window.confirm("Xóa phần này và chuyển tư liệu về cuối bài khi lưu?"))
            update({ ...article, sections: sections.filter(s => s.id !== section.id) });
        }}>Xóa phần</button>
      </div>;
    })}
    <button type="button" onClick={() => update({ ...article,
      sections: [...sections, { id: crypto.randomUUID(), heading: "", body: "" }] })}>＋ Thêm phần</button>
    <div className="layoutTitle">
      <h3>2. Bố trí tư liệu và chú thích</h3>
      <a href="#media">Quản lý ảnh và video ↓</a>
    </div>
    <p className="hint">Lưu mốc mới trước khi gắn ảnh. Chỉ tệp sẵn sàng hiện ở đây. Trong cùng vị trí, tệp phía trên hiện trước. Chọn cuối bài để gỡ liên kết.</p>
    {placements.map((p, i) => {
      const file = media.find(m => m.id === p.mediaId)!;
      const src = safeMedia(file.url);
      function edit(patch: Partial<Placement>) {
        update({ ...article, placements: placements.map(item => item === p ? { ...item, ...patch } : item) });
      }
      return <div key={file.id} className="placement">
        <div className="preview">
          {file.type === "IMAGE" && src && <Photo url={src} alt={file.altText || "Ảnh " + (i + 1)}/>}
          {file.type === "VIDEO" && src && <video controls preload="metadata" src={src}/>}
          {!src && <span>Chưa có đường dẫn xem trước.</span>}
        </div>
        <div className="placementFields">
          <div className="bar">
            <strong>{file.altText || (file.type === "IMAGE" ? "Ảnh " : "Video ") + (i + 1)}</strong>
            {controls("placements", i)}
          </div>
          <label>Vị trí<select value={p.target} onChange={e => edit({ target: e.target.value })}>
            <option value="gallery">Cuối bài</option>
            {file.type === "IMAGE" && <option value="hero" disabled={placements.some(x => x !== p && x.target === "hero")}>Ảnh đầu bài</option>}
            {sections.map((s, n) => <option key={s.id} value={"section:" + s.id}>Sau phần {n + 1} · {s.heading}</option>)}
            {points.map(m => m.id && <option key={m.id} value={"milestone:" + m.id}>Sau mốc · {m.title}</option>)}
          </select></label>
          <label>Chú thích<input maxLength={1000} value={p.caption} onChange={e => edit({ caption: e.target.value })}/></label>
          <label>Tác giả / đơn vị cung cấp<input maxLength={500} value={p.credit} onChange={e => edit({ credit: e.target.value })}/></label>
          <label>Đường dẫn nguồn (HTTPS)<input type="url" maxLength={2048} value={p.source} onChange={e => edit({ source: e.target.value })}/></label>
        </div>
      </div>;
    })}
  </>;
}
