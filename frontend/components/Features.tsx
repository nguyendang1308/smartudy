export function Features() {
  return (
    <section id="features">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">Vì sao chọn Smartudy</span>
          <h2>Học thông minh hơn, không học vẹt</h2>
          <p>Ba thứ làm Smartudy khác hẳn cách ôn thi truyền thống.</p>
        </div>
        <div className="feats">
          <div className="feat r card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 5h16v14H4z" />
                <path d="M8 9h8M8 13h6" />
              </svg>
            </div>
            <h3>Bài học do AI tạo</h3>
            <p>Nội dung luôn mới và bám sát đề TOEIC, nên bạn không gặp lại câu cũ hay học thuộc đáp án.</p>
          </div>
          <div className="feat l card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v18M8 7v10M16 7v10M4 10v4M20 10v4" />
              </svg>
            </div>
            <h3>Luyện Nghe &amp; Nói thật</h3>
            <p>Nhân vật AI đọc bài bằng giọng tự nhiên và nghe bạn nói, để kỹ năng âm thanh không bị bỏ quên.</p>
          </div>
          <div className="feat g card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 4h14l-1 7a6 6 0 0 1-12 0z" />
                <path d="M9 20h6M12 17v3" />
              </svg>
            </div>
            <h3>Học như chơi game</h3>
            <p>Bản đồ hành trình, XP, streak và huy hiệu cho bạn lý do quay lại học mỗi ngày.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
