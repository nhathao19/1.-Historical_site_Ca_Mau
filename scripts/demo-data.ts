type Entry = {
  sourceCode: string; commune: string; slug: string; name: string; address?: string;
  introduction: string; value: string; sources: string[]; dates: [string, string][];
};

export const entries: Entry[] = [
  {
    sourceCode: "32104", commune: "Xã Đá Bạc", slug: "hon-da-bac", name: "Hòn Đá Bạc",
    introduction: "Hòn Đá Bạc là khu di tích lịch sử cấp quốc gia ở xã Đá Bạc.",
    value: "Tìm hiểu lịch sử Hòn Đá Bạc là dịp tri ân những người đã góp sức bảo vệ Tổ quốc.",
    dates: [["22/6/2009", "Hòn Đá Bạc được công nhận là di tích lịch sử cấp quốc gia."]],
    sources: ["https://dabac.camau.gov.vn/gioi-thieu-chung",
      "https://congan.camau.gov.vn/ch40/8130-Dau-tu-ton-tao-Khu-Di-tich-lich-su-Quoc-gia-Hon-Da-Bac.mhtml"],
  },
  {
    sourceCode: "31942", commune: "Phường Giá Rai", slug: "dong-noc-nang", name: "Đồng Nọc Nạng",
    introduction: "Đồng Nọc Nạng ghi dấu cuộc đấu tranh của nông dân để giữ quyền sử dụng mảnh đất đã khai phá.",
    value: "Câu chuyện ở Giá Rai giúp người học hiểu công sức khai phá đất đai và khát vọng công lý của người nông dân.",
    dates: [["1928", "Nông dân đấu tranh bảo vệ quyền sử dụng đất tại Đồng Nọc Nạng."],
      ["1991", "Địa điểm diễn ra sự kiện được xếp hạng di tích quốc gia."]],
    sources: ["https://congan.camau.gov.vn/ch40/10238.html", "https://camau.nssc.gov.vn/su-kien-dong-noc-nang-gia-rai/"],
  },
  {
    sourceCode: "31894", commune: "Xã Châu Thới", slug: "den-tho-chu-tich-ho-chi-minh",
    name: "Đền thờ Chủ tịch Hồ Chí Minh", address: "Ấp Bà Chăng A, xã Châu Thới",
    introduction: "Đền thờ ở ấp Bà Chăng A là nơi người dân tưởng niệm Chủ tịch Hồ Chí Minh.",
    value: "Đến thăm đền, người học có thể suy ngẫm về lòng biết ơn và cách thể hiện tình yêu quê hương trong cuộc sống hằng ngày.",
    dates: [["1998", "Đền thờ được xếp hạng di tích quốc gia."]],
    sources: ["https://csdl.vietnamtourism.gov.vn/vcgt/?item=399",
      "https://congan.camau.gov.vn/ch40/7924-Cong-an-Ca-Mau-thiet-thuc-chao-mung-136-nam-Ngay-sinh-Bac.mhtml"],
  },
  {
    sourceCode: "31825", commune: "Phường Bạc Liêu", slug: "khu-luu-niem-nhac-si-cao-van-lau",
    name: "Khu lưu niệm nhạc sĩ Cao Văn Lầu",
    introduction: "Khu lưu niệm ở phường Bạc Liêu là nơi tưởng nhớ nhạc sĩ Cao Văn Lầu và tìm hiểu nghệ thuật đờn ca tài tử.",
    value: "Từ câu chuyện về người nhạc sĩ, người học có thể tìm hiểu cách các thế hệ gìn giữ di sản đờn ca tài tử.",
    dates: [["2014", "Khu lưu niệm được xếp hạng di tích quốc gia."]],
    sources: ["https://baochinhphu.vn/xep-hang-3-di-tich-quoc-gia-tai-tinh-bac-lieu-102161730.htm",
      "https://files-congbao.camau.gov.vn/congbao/2579/d-hosting-cmu-cmu_chinhquyen_639056251019073760.pdf#page=15"],
  },
  {
    sourceCode: "32134", commune: "Xã Lương Thế Trân", slug: "tuong-bia-tri-an-tieu-doan-u-minh-2",
    name: "Tượng bia tri ân Tiểu đoàn U Minh 2",
    introduction: "Tượng bia ở xã Lương Thế Trân là công trình tưởng niệm các thế hệ cán bộ, chiến sĩ Tiểu đoàn U Minh 2.",
    value: "Những dấu mốc của Tiểu đoàn U Minh 2 giúp thế hệ trẻ tìm hiểu truyền thống địa phương và tri ân những người đã cống hiến cho quê hương.",
    dates: [["29/4/1964", "Tiểu đoàn U Minh 2 thành lập tại ấp Bà Kẹo, xã Phong Lạc (địa danh lịch sử)."],
      ["1976", "Tiểu đoàn được phong tặng danh hiệu Anh hùng Lực lượng vũ trang nhân dân."],
      ["1983", "Tiểu đoàn lần thứ hai được phong tặng danh hiệu Anh hùng Lực lượng vũ trang nhân dân."],
      ["27/7/2026", "Khánh thành tượng bia tri ân Tiểu đoàn U Minh 2."]],
    sources: ["https://baocamau.vn/khanh-thanh-tuong-bia-tri-an-tieu-doan-u-minh-2-anh-hung-a131023.html"],
  },
];

export class DemoError extends Error {}

type Area = { id: string; sourceCode: string; isActive: boolean; name: string };
type Existing = { slug: string; communeId: string };

export function planDemo(areas: Area[], existing: Existing[], input = entries) {
  if (areas.length !== 64 || input.length !== 5 || new Set(input.map(e => e.slug)).size !== 5 ||
      new Set(input.map(e => e.sourceCode)).size !== 5) throw new DemoError("Thiếu dữ liệu hoặc trùng slug/mã địa bàn.");
  return input.map(entry => {
    const matches = areas.filter(a => a.sourceCode === entry.sourceCode);
    const area = matches[0];
    if (matches.length !== 1 || !area.isActive || area.name !== entry.commune) {
      throw new DemoError("Địa bàn không khớp: " + entry.sourceCode + " " + entry.commune);
    }
    const found = existing.find(row => row.slug === entry.slug);
    if (found && found.communeId !== area.id) {
      throw new DemoError("Slug " + entry.slug + " đã thuộc địa bàn khác, cần kiểm tra " + entry.sourceCode + ".");
    }
    return { entry, communeId: area.id, skip: !!found };
  });
}
