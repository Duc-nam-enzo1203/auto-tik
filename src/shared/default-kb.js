/**
 * Default Knowledge-Base documents built from:
 * - C:\auto-tik\document\documents.md
 * - C:\auto-tik\document\images\ (Dream Tears Size Charts)
 */

export const DEFAULT_KB_DOCS = [
  {
    id: 'doc-dreamtears-policy',
    name: 'Chính sách CSKH Dream Tears (documents.md)',
    updatedAt: '2026-12-01T00:00:00.000Z',
    chunks: [
      {
        id: 'dt-koc',
        title: 'KOC nhắn tin xin mẫu miễn phí hợp tác',
        keywordsText: 'koc kol xin mau mien phi booking affiliate review san pham',
        answer:
          'Dạ, bạn vui lòng nhắn trực tiếp đến bộ phận phụ trách duyệt KOC để được hỗ trợ đăng ký mẫu miễn phí nhé. Phần hỗ trợ CSKH của shop không phụ trách xét duyệt yêu cầu này nên chưa thể hỗ trợ bạn về vấn đề trên ạ. Cảm ơn bạn!',
      },
      {
        id: 'dt-change-before-receive',
        title: 'Muốn đổi size hoặc đổi mẫu khi chưa nhận được hàng (đơn đã đặt)',
        keywordsText: 'doi size doi mau chua nhan duoc hang don da dat dang giao doi don',
        answer:
          'Dạ, hiện tại mình chưa nhận được hàng nên shop chưa thể hỗ trợ đổi size hoặc màu ngay được ạ. Mình vui lòng nhận hàng trước, sau đó kiểm tra sản phẩm và nhắn lại shop để được hỗ trợ đổi size theo quy định chính sách, hoặc đặt lại đơn mới khác ạ.',
      },
      {
        id: 'dt-cancel-order',
        title: 'Khách muốn hủy đơn hàng đã xác nhận hoặc đang giao',
        keywordsText: 'huy don huy hang khong mua nua tu choi nhan hang shipper',
        answer:
          'Bên mình hiện không thể hủy đơn khi đơn đã được xác nhận/giao cho đơn vị vận chuyển ạ. Nếu bạn không có nhu cầu nhận hàng, khi bên giao hàng tới bạn vui lòng báo từ chối nhận để đơn được hoàn ngược về shop.',
      },
      {
        id: 'dt-refund-return',
        title: 'Khách muốn hoàn hàng hoàn tiền',
        keywordsText: 'hoan hang hoan tien tra hang tra lai hang muon hoan tien',
        answer:
          'Dạ, nếu mình không có nhu cầu nhận hàng và muốn hoàn tiền, mình vui lòng tạo yêu cầu hoàn hàng/hoàn tiền trên TikTok Shop và chọn lý do “Đổi ý” giúp shop ạ. Sau khi đơn vị vận chuyển đến lấy hàng và cập nhật trạng thái hoàn hàng trên hệ thống, TikTok Shop mới tiến hành xét duyệt và xử lý hoàn tiền theo quy định ạ. Shop không trực tiếp hoàn tiền, mong mình thông cảm ạ.',
      },
      {
        id: 'dt-urge-delivery',
        title: 'Khách giục giao hàng sớm hỏi bao giờ nhận được',
        keywordsText: 'giuc giao hang giao nhanh giao som bao gio nhan duoc may ngay toi du kien giao hang',
        answer:
          'Nếu mình muốn biết chính xác hơn khoảng thời gian nhận hàng, mình có thể vào chi tiết đơn hàng và xem tại mục “Dự kiến giao hàng”. Tại đây sẽ hiển thị thời gian giao hàng dự kiến để mình chủ động sắp xếp nhận hàng.',
      },
      {
        id: 'dt-exchange-after-receive',
        title: 'Khách muốn đổi size khi đã nhận hàng (có thu phí ship)',
        keywordsText: 'muon doi size da nhan hang doi tra trong vong 15 ngay nguyen tem mac phi ship doi size',
        answer:
          'Sản phẩm được đổi/trả trong vòng 15 ngày tính từ ngày nhận hàng, sản phẩm cần còn nguyên tình trạng ban đầu, chưa qua sử dụng, chưa giặt tẩy, chưa chỉnh sửa và còn đầy đủ tem/tag/phụ kiện nếu có (lưu ý đổi size theo nhu cầu có thu phí ship ạ). Mình vui lòng cho shop xin ảnh thể hiện rõ sản phẩm còn nguyên tem mác ạ.',
      },
      {
        id: 'dt-live-size-support',
        title: 'Khách đặt trên live hoặc phản hồi shop tư vấn size mặc rộng chật',
        keywordsText: 'dat tren live shop tu van size tv size mac rong mac chat khong ho tro ship',
        answer:
          'Bạn đặt trên live đúng không ạ? Nếu đặt trên live và do shop tư vấn size bị rộng/chật thì không mất phí ship đổi nha bạn!',
      },
      {
        id: 'dt-defect-wrong-item',
        title: 'Hàng lỗi hoặc gửi nhầm mẫu muốn đổi về đúng mẫu (không mất phí đổi)',
        keywordsText: 'hang loi bi rach gui nham mau sai mau giao nham doi ve dung mau khong mat phi doi',
        answer:
          'Dạ, shop rất xin lỗi mình vì sự cố hàng lỗi/gửi nhầm mẫu ạ! Trường hợp này mình muốn đổi về đúng sản phẩm như trên mẫu đã đặt sẽ hoàn toàn KHÔNG mất phí đổi ạ. Mình vui lòng gửi giúp shop ảnh/video sản phẩm thực tế nhận được để shop kiểm tra và hỗ trợ đổi hàng miễn phí cho mình ngay nhé ạ!',
      },
      {
        id: 'dt-exchange-no-tag',
        title: 'Khách hàng muốn đổi hàng nhưng không còn tem mác đã sử dụng',
        keywordsText: 'mat tem mac khong con tem mac cat tag giat roi da su dung doi hang',
        answer:
          'Dạ, shop hỗ trợ đổi hàng khi sản phẩm còn nguyên tem mác và chưa qua sử dụng ạ. Trường hợp áo không còn tem mác, bị hư hỏng hoặc đã qua sử dụng, shop rất tiếc không thể hỗ trợ đổi hàng. Mong mình thông cảm và phối hợp cùng shop ạ!',
      },
      {
        id: 'dt-change-order-info',
        title: 'Khách muốn thay đổi thông tin địa chỉ số điện thoại sau khi đặt hàng',
        keywordsText: 'thay doi thong tin don hang doi dia chi doi sdt so dien thoai sau khi dat',
        answer:
          'Dạ, shop rất tiếc ạ. Do đơn hàng của mình đã được xác nhận và đang trong quá trình xử lý/vận chuyển nên shop không thể hỗ trợ thay đổi thông tin đơn hàng trước khi nhận hàng ạ. Mong mình thông cảm và nhận hàng theo thông tin đã đặt giúp shop nhé ạ.',
      },
    ],
  },
  {
    id: 'doc-dreamtears-sizecharts',
    name: 'Bảng size Dream Tears (images)',
    updatedAt: '2026-12-01T00:00:00.000Z',
    chunks: [
      {
        id: 'dt-size-tshirt',
        title: 'Bảng size Áo T-Shirt Form Regular',
        keywordsText: 'bang size ao t-shirt tshirt regular size s m l xl ngang ao dai ao',
        answer:
          'Bảng size Áo T-Shirt Dream Tears (Form Regular): Size S (<1m70, 50-60kg, Ngang 52, Dài 68, Tay 21) | Size M (>1m70, 61-68kg, Ngang 54, Dài 70, Tay 22) | Size L (>1m73, 69-77kg, Ngang 56, Dài 72, Tay 23) | Size XL (>1m75, 78-85kg, Ngang 58, Dài 74, Tay 24).',
      },
      {
        id: 'dt-size-longtee',
        title: 'Bảng size Áo Long Tee tay dài',
        keywordsText: 'bang size ao long tee longtee tay dai size s m l xl',
        answer:
          'Bảng size Áo Long Tee Dream Tears: Size S (<1m70, 50-60kg, Ngang 54, Dài 68, Tay 63) | Size M (>1m70, 61-68kg, Ngang 56, Dài 70, Tay 64) | Size L (>1m73, 69-77kg, Ngang 58, Dài 72, Tay 65) | Size XL (>1m75, 78-85kg, Ngang 60, Dài 74, Tay 66).',
      },
      {
        id: 'dt-size-sweater',
        title: 'Bảng size Áo Sweater Beyond Reality',
        keywordsText: 'bang size ao sweater beyond reality size m l xl',
        answer:
          'Bảng size Áo Sweater Dream Tears: Size M (<1m72, <60kg, Ngang 62, Dài 60, Tay 52) | Size L (>1m73, 61-71kg, Ngang 64, Dài 62, Tay 53) | Size XL (>1m73, 72-85kg, Ngang 66, Dài 64, Tay 54).',
      },
      {
        id: 'dt-size-hoodie',
        title: 'Bảng size Áo Hoodie Dream Tears',
        keywordsText: 'bang size ao hoodie size m l xl',
        answer:
          'Bảng size Áo Hoodie Dream Tears: Size M (<1m72, <60kg, Ngang 65, Dài 57, Tay 50) | Size L (<1m73, 61-71kg, Ngang 67, Dài 58, Tay 51) | Size XL (>1m73, 72-85kg, Ngang 69, Dài 59, Tay 52).',
      },
      {
        id: 'dt-size-cargo',
        title: 'Bảng size Quần Dài Cargo',
        keywordsText: 'bang size quan dai cargo tui hop size s m l xl',
        answer:
          'Bảng size Quần Dài Cargo Dream Tears: Size S (<1m70, 50-59kg, Dài 101, Cạp 70, Ống 22) | Size M (>1m70, 60-67kg, Dài 102, Cạp 72, Ống 23) | Size L (>1m73, 68-77kg, Dài 103, Cạp 74, Ống 25) | Size XL (>1m75, 78-85kg, Dài 104, Cạp 76, Ống 26).',
      },
      {
        id: 'dt-size-short',
        title: 'Bảng size Quần Short Gió',
        keywordsText: 'bang size quan short gio quan dui size s m l xl',
        answer:
          'Bảng size Quần Short Gió Dream Tears: Size S (<1m70, 50-59kg, Dài 43.5, Cạp 68, Ống 28) | Size M (>1m70, 60-67kg, Dài 44.5, Cạp 70, Ống 29) | Size L (>1m73, 68-77kg, Dài 45, Cạp 72, Ống 30) | Size XL (>1m75, 78-85kg, Dài 46, Cạp 74, Ống 32).',
      },
      {
        id: 'dt-size-quanni',
        title: 'Bảng size Quần Nỉ Dream Tears',
        keywordsText: 'bang size quan ni quan dai ni size m l xl',
        answer:
          'Bảng size Quần Nỉ Dream Tears: Size M (>1m70, <60kg, Cạp 68, Dài 98, Ống 27) | Size L (>1m73, 61-71kg, Cạp 70, Dài 99, Ống 28) | Size XL (>1m75, 72-85kg, Cạp 72, Dài 100, Ống 29).',
      },
    ],
  },
];
