export type Story = {
  slug: string; code: "31825" | "32025" | "32244" | "31864" | "31894"; address: string; introduction: string; value: string;
  biography: string; topics: [string, string][]; sources: string[];
  events: [date: string, title: string, description: string, sourceNumber: number, seedIndex?: number][];
};

const record = "https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/";
export const stories: Story[] = [
  {
    slug: "khu-luu-niem-nhac-si-cao-van-lau", code: "31825", address: "Đường Ninh Bình, phường Bạc Liêu",
    introduction: "Từ hình dáng cây đờn kìm đến tượng nhạc sĩ Cao Văn Lầu, khu lưu niệm ở Bạc Liêu dẫn người xem vào câu chuyện hình thành và gìn giữ nghệ thuật đờn ca tài tử Nam Bộ.",
    biography: "Khu lưu niệm phát triển từ một khu tưởng niệm nhạc sĩ đã có trước đó. Ngày 25/04/2014, trong Festival Đờn ca tài tử quốc gia lần thứ nhất, công trình mở rộng được khánh thành. Cũng tại dịp này, khu lưu niệm đón bằng xếp hạng di tích quốc gia. [1, 2]",
    topics: [
      ["Từ cây đờn kìm đến sân khấu cải lương", "Ở Đài Nguyệt Cầm, người xem có thể nhận ra dáng tròn của cây đờn kìm. Trong khuôn viên, những nhạc cụ bằng đá gợi hình dung về một buổi hòa đờn. [2]\n\nTừ tượng Cao Văn Lầu, hãy tìm đến phần trưng bày về cuộc đời và sự nghiệp của ông. Câu chuyện Dạ cổ hoài lang gợi một cách tìm hiểu mối liên hệ giữa lối đờn ca của người tài tử và nghệ thuật kể chuyện bằng lời ca trên sân khấu cải lương."],
      ["Gìn giữ không gian lưu niệm", "Ngày 14/07/2025, Bộ Văn hóa, Thể thao và Du lịch đăng tin về dự án tu bổ, chống xuống cấp tại khu lưu niệm. Đây là mốc công bố thông tin về công tác bảo tồn. [3]"],
    ],
    value: "Chọn một nhạc cụ trong khu trưng bày và thử giải thích vì sao người thiết kế lại đưa hình dáng của nó vào kiến trúc khu lưu niệm.",
    sources: [
      "https://baochinhphu.vn/xep-hang-3-di-tich-quoc-gia-tai-tinh-bac-lieu-102161730.htm",
      "https://dantri.com.vn/van-hoa/an-tuong-cac-nhac-cu-khung-bang-da-trong-khu-luu-niem-nhac-si-cao-van-lau-1398951003.htm",
      "https://bvhttdl.gov.vn/Pages/chi-tiet.aspx?url=/ca-mau-nang-cap-khu-luu-niem-don-ca-tai-tu-20250714102301198.htm",
      "https://creativecommons.org/licenses/by-sa/3.0/",
    ],
    events: [
      ["2014", "Xếp hạng di tích quốc gia", "Bộ Văn hóa, Thể thao và Du lịch xếp hạng khu lưu niệm. Báo Chính phủ đưa tin ngày 03/04/2014.", 1, 0],
      ["25/04/2014", "Khánh thành công trình mở rộng", "Lễ khánh thành và trao bằng xếp hạng diễn ra trong kỳ Festival Đờn ca tài tử quốc gia đầu tiên.", 2],
      ["14/07/2025", "Thông tin về dự án tu bổ", "Bộ Văn hóa, Thể thao và Du lịch giới thiệu kế hoạch bảo vệ công trình trước tình trạng xuống cấp.", 3],
    ],
  },
  {
    slug: "cai-nhuc-tan-thanh", code: "32025", address: "Đường Nguyễn Văn Lang, khóm 4, phường Tân Thành",
    introduction: "Ở Cái Nhúc, ký ức về những người khai hoang, lập làng gắn với câu chuyện các thế hệ người dân Tân Thành cùng góp sức cho quê hương.",
    biography: "Trên nền di tích gốc, nhà tưởng niệm Cái Nhúc – Tân Thành được khởi công ngày 07/03/2023 và khánh thành ngày 12/11 cùng năm. Công trình mang dáng dấp nhà Nam Bộ ba gian hai chái. [2]",
    topics: [
      ["Những lớp ký ức của làng", "Hồ sơ di tích đưa người đọc trở lại những năm 1929–1930, khi các tổ chức yêu nước và Chi bộ Đảng xã Tân Thành lần lượt hình thành. Những sự kiện ấy diễn ra từ lâu trước khi người dân có nhà tưởng niệm hôm nay. [1]"],
      ["Từ gian thờ đến nơi trưng bày", "Nhà tưởng niệm là nơi tri ân các bậc tiền nhân và người có công. Khu trưng bày lưu giữ tư liệu để người đến sau tìm hiểu lịch sử của vùng đất mình đang sống. [2, 3]"],
    ],
    value: "Khi xem một tư liệu, hãy ghi lại tên người, thời gian và việc họ đã làm cho cộng đồng. Dùng những chi tiết ấy để kể lại một câu chuyện về lòng biết ơn.",
    sources: [
      record + "c%C3%A1i-nh%C3%BAc-t%C3%A2n-th%C3%A0nh",
      "https://baocamau.vn/khanh-thanh-nha-tuong-niem-cai-nhuc-tan-thanh-a30024.html",
      "https://baocamau.vn/di-tich-lich-su-cach-mang-cai-nhuc-tan-thanh-don-nhan-bang-xep-hang-cap-tinh-a126006.html",
    ],
    events: [
      ["Tháng 3/1929", "Hình thành chi hội thanh niên", "Theo lý lịch di tích, Chi hội Việt Nam Thanh niên Cách mạng Đồng chí hội ra đời tại Tân Thành.", 1],
      ["Tháng 10/1930", "Thành lập chi bộ xã", "Chi bộ Đảng xã Tân Thành được thành lập, đánh dấu một bước phát triển của phong trào yêu nước địa phương.", 1, 0],
      ["Cuối năm 1944", "Khôi phục chi bộ", "Hồ sơ địa phương ghi nhận chi bộ ở Tân Thành được khôi phục vào cuối năm 1944.", 1],
      ["07/03/2023", "Khởi công nhà tưởng niệm", "Công trình tưởng nhớ tiền nhân và người có công bắt đầu được xây trên nền di tích gốc.", 2],
      ["12/11/2023", "Khánh thành nhà tưởng niệm", "Ngôi nhà ba gian hai chái trở thành nơi tưởng niệm và giới thiệu lịch sử quê hương.", 2, 1],
      ["14/01/2026", "Xếp hạng di tích cấp tỉnh", "UBND tỉnh Cà Mau ban hành Quyết định 102/QĐ-UBND xếp hạng di tích lịch sử cách mạng Cái Nhúc – Tân Thành.", 1, 2],
      ["03/02/2026", "Đón nhận bằng xếp hạng", "Địa phương tổ chức lễ công bố quyết định và trao bằng xếp hạng di tích cấp tỉnh.", 3, 3],
    ],
  },
  {
    slug: "dinh-than-tan-thanh", code: "32025", address: "Khóm 3, phường Tân Thành",
    introduction: "Một cây thước đo đạc, một đạo sắc phong và bức bình phong trước đình mở ra ba cách đọc lịch sử Đình thần Tân Thành.",
    biography: "Theo lời kể của người xưa được ghi trong lý lịch di tích, ông Nguyễn Văn Vinh dựng đình vào đầu thế kỷ XIX bằng những vật liệu đơn sơ. Qua nhiều lần sửa sang, đến năm 1925 đình đã tương đối hoàn chỉnh theo lối đình làng Nam Bộ. [1]",
    topics: [
      ["Dấu thời gian trên hiện vật", "Cây thước gợi chuyện đo đạc đất đai, còn sắc phong cho biết vị thần được thờ ở đình. Hai hiện vật có niên đại riêng, giúp người đọc lần theo lịch sử của làng khi chưa biết chính xác ngày dựng đình. [1]"],
      ["Bình phong và nghệ thuật chạm khắc", "Từ bức bình phong, hãy nhìn tiếp những chi tiết chạm khắc trên kiến trúc đình. Có thể bắt đầu bằng việc phác lại một họa tiết rồi tìm xem họa tiết ấy xuất hiện ở đâu trong không gian sinh hoạt chung của làng. [2]"],
    ],
    value: "Đặt lời kể về người dựng đình bên cạnh niên đại ghi trên hiện vật. Mỗi loại tư liệu giúp ta biết điều gì và còn để ngỏ câu hỏi nào?",
    sources: [record + "%C4%91%C3%ACnh-th%E1%BA%A7n-t%C3%A2n-th%C3%A0nh", "https://www.dulichvn.org.vn/index.php/item/ca-mau-doc-dao-kien-truc-binh-phong-50113"],
    events: [
      ["Đầu thế kỷ XIX", "Tương truyền về buổi đầu dựng đình", "Lời kể địa phương gắn tên ông Nguyễn Văn Vinh với ngôi đình đầu tiên. Ngày dựng cụ thể chưa rõ.", 1],
      ["Tháng 10/1822", "Niên đại cây thước", "Lý lịch di tích ghi nhận cây thước dùng để đo đạc được ban vào tháng này.", 1],
      ["08/01/1853", "Sắc phong Thành Hoàng Bổn Cảnh", "Ngày 29 tháng 11 năm Tự Đức thứ năm ghi trên sắc phong tương ứng ngày 08/01/1853 dương lịch theo hồ sơ di tích.", 1],
      ["1925", "Tu sửa đình", "Đợt tu sửa định hình tương đối hoàn chỉnh kiến trúc đình làng Nam Bộ sau nhiều lần sửa sang.", 1, 0],
      ["06/02/2009", "Xếp hạng di tích cấp tỉnh", "Đình thần Tân Thành được công nhận theo Quyết định 185/QĐ-UBND của UBND tỉnh Cà Mau.", 1, 1],
    ],
  },
  {
    slug: "dinh-than-tan-dinh", code: "32025", address: "Ấp Bình Định, phường Tân Thành",
    introduction: "Người dân còn gọi Đình thần Tân Định là đình Ông Cọp. Tên gọi dân gian ấy gợi nhớ những câu chuyện được truyền lại qua nhiều đời ở ấp Bình Định.",
    biography: "Theo hồ sơ di tích, khoảng năm 1837, người dân tôn tạo ngôi miếu thờ thành đình. Đình thờ Thành Hoàng Bổn Cảnh và tưởng nhớ các bậc tiền nhân đã góp công khai khẩn vùng đất. [1]",
    topics: [
      ["Tên gọi đình Ông Cọp", "Tín ngưỡng Ông Cọp là một phần đời sống tinh thần của cư dân nơi đây. Những truyền thuyết quanh tên đình cho thấy cách người dân kể về vùng đất của mình. Niên đại của đình được tìm hiểu qua hồ sơ di tích và sắc phong. [1]"],
      ["Ngày hội Kỳ Yên", "Theo hồ sơ, lễ Kỳ Yên diễn ra vào ngày 10 và 11 tháng Hai âm lịch. Dịp lễ đưa người dân về đình, cùng tưởng nhớ người đi trước và gìn giữ phong tục chung của làng. [1]"],
    ],
    value: "Khi dự lễ, hãy tìm hiểu quy ước của cộng đồng trước khi quan sát hoặc chụp ảnh. Tôn trọng tín ngưỡng của người dân là một cách cùng nhau giữ gìn di sản.",
    sources: ["https://www.camauditich.edu.vn/di-t%C3%ADch-c%E1%BA%A5p-t%E1%BB%89nh-84/43-%C4%91%C3%ACnh-th%E1%BA%A7n-t%C3%A2n-%C4%91%E1%BB%8Bnh",
      "https://congbao.camau.gov.vn/?Num=2652&p_Gazette=8280&pageid=29634&type=1"],
    events: [
      ["Khoảng năm 1837", "Từ miếu thờ thành đình", "Theo tư liệu di tích, ngôi miếu được tôn tạo thành đình vào khoảng thời gian này.", 1],
      ["29/11/1852 âm lịch", "Sắc phong thời Tự Đức", "Hồ sơ ghi ngày 29 tháng 11 âm lịch cho sắc phong Thành Hoàng Bổn Cảnh của đình Tân Định.", 1],
      ["21/09/2023", "Xếp hạng di tích cấp tỉnh", "Quyết định 1690/QĐ-UBND của UBND tỉnh Cà Mau ghi nhận Đình thần Tân Định là di tích cấp tỉnh.", 2, 0],
    ],
  },
];
