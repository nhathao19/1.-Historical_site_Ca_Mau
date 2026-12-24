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

  {
    sourceCode: "32025", commune: "Phường Tân Thành", slug: "cai-nhuc-tan-thanh",
    name: "Di tích lịch sử cách mạng Cái Nhúc – Tân Thành",
    address: "Đường Nguyễn Văn Lang, khóm 4, phường Tân Thành",
    introduction: "Di tích ghi dấu quá trình khai phá, lập làng và truyền thống cách mạng của người dân Tân Thành.",
    value: "Tri ân tiền nhân, tìm hiểu lịch sử địa phương và trách nhiệm giữ gìn di sản quê hương.",
    dates: [["1930", "Chi bộ Đảng xã Tân Thành được thành lập."],
      ["12/11/2023", "Khánh thành nhà tưởng niệm."],
      ["14/01/2026", "Di tích được xếp hạng cấp tỉnh theo Quyết định 102/QĐ-UBND."],
      ["03/02/2026", "Công bố quyết định xếp hạng di tích."]],
    sources: ["https://tanthanh.camau.gov.vn/van-hoa-xa-hoi/le-cong-bo-xep-hang-di-tich-lich-su-cap-tinh-di-tich-lich-su-cach-mang-cai-nhuc-tan-thanh-128662",
      "https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/c%C3%A1i-nh%C3%BAc-t%C3%A2n-th%C3%A0nh"],
  },
  {
    sourceCode: "32025", commune: "Phường Tân Thành", slug: "dinh-than-tan-thanh", name: "Đình thần Tân Thành",
    introduction: "Đình thần Tân Thành gìn giữ nét sinh hoạt cộng đồng và kiến trúc đình làng Nam Bộ.",
    value: "Tìm hiểu vai trò của đình làng trong đời sống cộng đồng và gìn giữ bản sắc văn hóa địa phương.",
    dates: [["1925", "Đình được tu sửa theo kiến trúc đình làng Nam Bộ."],
      ["06/02/2009", "Đình được xếp hạng di tích cấp tỉnh theo Quyết định 185/QĐ-UBND."]],
    sources: ["https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/%C4%91%C3%ACnh-th%E1%BA%A7n-t%C3%A2n-th%C3%A0nh"],
  },
  {
    sourceCode: "32025", commune: "Phường Tân Thành", slug: "dinh-than-tan-dinh", name: "Đình thần Tân Định",
    introduction: "Đình thần Tân Định còn được gọi là Đình Ông Cọp, gắn với sinh hoạt tín ngưỡng và lễ Kỳ Yên.",
    value: "Khám phá truyền thống sinh hoạt văn hóa cộng đồng và ý thức bảo tồn di sản.",
    dates: [["21/09/2023", "Đình được xếp hạng di tích cấp tỉnh theo Quyết định 1690/QĐ-UBND."]],
    sources: ["https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/%C4%91%C3%ACnh-th%E1%BA%A7n-t%C3%A2n-%C4%91%E1%BB%8Bnh"],
  },
];

export class DemoError extends Error {}

type Area = { id: string; sourceCode: string; isActive: boolean; name: string };
type Existing = { slug: string; communeId: string };

export function planDemo(areas: Area[], existing: Existing[], input = entries) {
  if (areas.length !== 64 || input.length !== entries.length || new Set(input.map(e => e.slug)).size !== entries.length) throw new DemoError("Thiếu dữ liệu hoặc trùng slug/mã địa bàn.");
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
