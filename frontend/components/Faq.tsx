export function Faq() {
  return (
    <section id="faq">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">Hỏi đáp</span>
          <h2>Những điều bạn có thể đang thắc mắc</h2>
        </div>
        <div className="faq">
          <details className="qa card reveal" open>
            <summary>
              Smartudy có miễn phí không?<span className="pm">+</span>
            </summary>
            <div className="ans">
              Bạn bắt đầu hoàn toàn miễn phí với lộ trình và bài học hằng ngày. Các gói nâng cao sẽ có sau.
            </div>
          </details>
          <details className="qa card reveal">
            <summary>
              Mất gốc thì học được không?<span className="pm">+</span>
            </summary>
            <div className="ans">
              Được. Sau bài đánh giá đầu vào, AI xếp bạn vào đúng điểm xuất phát và cho nội dung vừa sức, tăng dần theo
              tiến bộ.
            </div>
          </details>
          <details className="qa card reveal">
            <summary>
              Hiện có những kỹ năng và chứng chỉ nào?<span className="pm">+</span>
            </summary>
            <div className="ans">
              Giai đoạn đầu tập trung TOEIC với hai kỹ năng Nghe và Đọc. Nói, Viết và các chứng chỉ khác đang được phát
              triển.
            </div>
          </details>
          <details className="qa card reveal">
            <summary>
              Học trên điện thoại được không?<span className="pm">+</span>
            </summary>
            <div className="ans">
              Được. Smartudy chạy trên trình duyệt, nên bạn học được trên cả máy tính lẫn điện thoại.
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
