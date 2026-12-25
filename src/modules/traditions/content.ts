import type { Article } from "../sites/article";
import type { Site } from "../learning/catalog";
import type { HistoricalProfile } from "./profiles";

export type Edition = {
  slug: string; title: string; lead: string; sources: string[];
  article: Article; milestones: Site["milestones"];
  historicalProfiles?: HistoricalProfile[] | null;
};

function key(n: number) {
  return "a1220000-0000-4000-8000-" + String(n).padStart(12, "0");
}

export const originals: Edition[] = [
  {
    slug: "llvt-ca-mau", title: "Truyền thống lực lượng vũ trang tỉnh Cà Mau",
    lead: "Ngày 23/8/1945, giữa cuộc Tổng khởi nghĩa Tháng Tám, các đơn vị vũ trang tiền thân cùng nhân dân Cà Mau đứng lên giành chính quyền. Ngày ấy trở thành Ngày truyền thống của lực lượng vũ trang tỉnh.",
    sources: ["https://baocamau.vn/luc-luong-vu-trang-tinh-ca-mau-viet-tiep-ban-hung-ca-trong-ky-nguyen-moi-a131798.html","https://xaydungchinhsach.chinhphu.vn/cong-bo-quyet-dinh-doi-voi-cac-don-vi-thuoc-quan-khu-9-119250624165945061.htm"],
    article: { sections: [
      { id: key(1), heading: "16 chữ vàng", body: "Trung thành - Anh dũng, Đoàn kết - Sáng tạo,\nBám dân - Lập cứ, Vững chắc - Quyết thắng" },
      { id: key(2), heading: "Gắn bó với nhân dân", body: "Trong những ngày Tết quân dân, cán bộ, chiến sĩ cùng bà con chăm lo cho các gia đình có hoàn cảnh khó khăn. Tình cảm ấy còn hiện diện trong những căn nhà mới thay cho mái nhà tạm.\n\nSau khi Bạc Liêu và Cà Mau hợp nhất năm 2025, các thế hệ từ hai địa phương cùng tiếp nối truyền thống đoàn kết. Những việc làm đền ơn đáp nghĩa hôm nay cũng là cách tri ân những người đã hy sinh cho quê hương." },
    ], placements: [] },
    milestones: [
      { id: key(3), dateLabel: "23/8/1945", title: "Ngày truyền thống", description: "Dấu mốc gắn với cuộc Tổng khởi nghĩa Tháng Tám ở Cà Mau.", sortOrder: 0 },
      { id: key(4), dateLabel: "24/6/2025", title: "Tiếp nối truyền thống hai địa phương", description: "Công bố quyết định tổ chức lại Bộ Chỉ huy Quân sự cấp tỉnh trong quá trình hợp nhất Bạc Liêu và Cà Mau.", sortOrder: 1 },
    ],
  },
  {
    slug: "trung-doan-896", title: "Trung đoàn Bộ binh 896",
    lead: "Từ những trang tư liệu về Tiểu đoàn U Minh 2 đến câu chuyện giúp dân trong mùa lúa ngập, có một sợi dây nối các thế hệ. Đó là tình cảm gắn bó với người dân Cà Mau.",
    sources: ["https://nvsk.vnanet.vn/chu-tich-quoc-hoi-vuong-dinh-hue-tham-chuc-tet-tai-tieu-doan-u-minh-2-tinh-ca-mau-8-120960.vna","https://www.qdnd.vn/nuoi-duong-van-hoa-bo-doi-cu-ho/trung-doan-bo-binh-896-ca-mau-dam-minh-cuu-lua-giua-dong-ngap-nuoc-1058811"],
    article: { sections: [
      { id: key(5), heading: "Ký ức U Minh", body: "Tư liệu của Thông tấn xã Việt Nam ghi nhận truyền thống của Tiểu đoàn U Minh 2 gắn với Trung đoàn 896. Tiểu đoàn U Minh 2 là đơn vị hai lần được tuyên dương Anh hùng Lực lượng vũ trang nhân dân." },
      { id: key(6), heading: "Một mùa lúa, một câu chuyện sẻ chia", body: "Tháng 9/2026, Báo Quân đội nhân dân kể chuyện cán bộ, chiến sĩ Trung đoàn giúp bà con thu hoạch lúa bị ngập. Giữa lúc người dân lo mất mùa, cùng nhau gặt lúa là cách thiết thực để san sẻ khó khăn." },
      { id: key(7), heading: "Bài học truyền thống", body: "Ở quê hương mình, em có thể cùng bạn bè làm gì để giúp một gia đình đang gặp khó khăn? Từ câu chuyện mùa lúa, hãy thử chọn một việc vừa sức và cùng nhau thực hiện." },
    ], placements: [] },
    milestones: [
      { id: key(8), dateLabel: "24/01/2022", title: "Tư liệu về Tiểu đoàn U Minh 2", description: "Thông tấn xã Việt Nam ghi lại câu chuyện truyền thống của đơn vị.", sortOrder: 0 },
      { id: key(9), dateLabel: "30/09/2026", title: "Chung tay cùng người dân", description: "Báo Quân đội nhân dân đăng bài về những ngày giúp bà con thu hoạch lúa.", sortOrder: 1 },
    ],
  },
];
