import { Landscape, Shell } from "@/modules/learning/shell";

export const metadata = { title: "Truyền thống lực lượng vũ trang tỉnh Cà Mau" };

export default function Tradition() {
  return <Shell tradition>
    <article className="article tradition">
      <div className="date">Ngày truyền thống · 23/8/1945</div>
      <h1>Truyền thống lực lượng vũ trang tỉnh <em>Cà Mau</em></h1>
      <p>Ngày 23/8/1945, trong cuộc Tổng khởi nghĩa Tháng Tám, các đơn vị vũ trang tiền thân đã cùng
        nhân dân Cà Mau đứng lên giành chính quyền. Ngày ấy trở thành Ngày truyền thống của lực lượng
        vũ trang tỉnh.</p>
      <blockquote>
        <strong>16 chữ vàng</strong>
        <span>Trung thành - Anh dũng,</span>{" "}<span>Đoàn kết - Sáng tạo,</span>
        <br/> <span>Bám dân - Lập cứ,</span>{" "}<span>Vững chắc - Quyết thắng</span>
      </blockquote>
      <h2>Gắn bó với nhân dân</h2>
      <p>Trong quá trình hợp nhất hai tỉnh Bạc Liêu và Cà Mau năm 2025, Quân khu 9 công bố quyết định
        sáp nhập, tổ chức lại Bộ Chỉ huy Quân sự cấp tỉnh vào ngày 24/6/2025.
        Sau hợp nhất, cán bộ, chiến sĩ từ hai địa phương cùng tiếp nối truyền thống đoàn kết, bám dân.</p>
      <p>Qua những dịp Tết quân dân và phong trào xóa nhà tạm, cán bộ, chiến sĩ cùng người dân
        chăm lo cho các gia đình có hoàn cảnh khó khăn. Bên cạnh công tác dân vận, các hoạt động
        đền ơn đáp nghĩa là cách thế hệ hôm nay tri ân những người đã hy sinh cho quê hương.</p>
      <footer>
        <div><strong>Nguồn tư liệu</strong>
          <a href="https://baocamau.vn/luc-luong-vu-trang-tinh-ca-mau-viet-tiep-ban-hung-ca-trong-ky-nguyen-moi-a131798.html">Bài viết của Chỉ huy trưởng Bộ CHQS tỉnh · Báo Cà Mau, 23/8/2026</a>
          <a href="https://xaydungchinhsach.chinhphu.vn/cong-bo-quyet-dinh-doi-voi-cac-don-vi-thuoc-quan-khu-9-119250624165945061.htm">Lễ công bố quyết định · Cổng Thông tin điện tử Chính phủ, 24/6/2025</a>
        </div>
        <Landscape/>
      </footer>
    </article>
  </Shell>;
}
