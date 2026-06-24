import { PixelSprite } from "@/components/PixelSprite";

export function Characters() {
  return (
    <section id="characters">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">Nhân vật AI</span>
          <h2>Chọn người bạn học hợp gu bạn</h2>
          <p>Mỗi nhân vật có một giọng nói và cách dạy riêng. Bắt đầu cùng Luna, rồi khám phá thêm.</p>
        </div>
        <div className="chars">
          <div className="char hero-char card reveal">
            <PixelSprite name="luna" className="cav" />
            <div>
              <div className="nm">Luna</div>
              <div className="role">Dịu dàng · cho người mới</div>
            </div>
            <p>
              Kiên nhẫn, đi từng bước nhỏ và luôn khích lệ. Luna giúp bạn lấy lại tự tin từ con số 0, giải thích bằng
              tiếng Việt khi cần.
            </p>
            <span className="voicechip">🔊 Nghe thử giọng Luna</span>
          </div>
          <div className="char card reveal">
            <PixelSprite name="kai" className="cav" />
            <div>
              <div className="nm">Kai</div>
              <div className="role">Năng động · hội thoại</div>
            </div>
            <p>Vui tính, học qua tình huống đời thường.</p>
          </div>
          <div className="char card reveal">
            <PixelSprite name="anna" className="cav" />
            <div>
              <div className="nm">Ms. Anna</div>
              <div className="role">Nghiêm túc · kỹ thuật làm bài</div>
            </div>
            <p>Chuẩn chỉnh ngữ pháp và mẹo phòng thi.</p>
          </div>
          <div className="char card reveal">
            <PixelSprite name="park" className="cav" />
            <div>
              <div className="nm">Prof. Park</div>
              <div className="role">Hài hước · ghi nhớ lâu</div>
            </div>
            <p>Dạy từ vựng bằng câu chuyện khó quên.</p>
          </div>
          <div className="char card reveal">
            <PixelSprite name="grace" className="cav" />
            <div>
              <div className="nm">Grace</div>
              <div className="role">Ấm áp · luyện nghe</div>
            </div>
            <p>Nói chậm, rõ — hợp khi bạn mới luyện Nghe.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
