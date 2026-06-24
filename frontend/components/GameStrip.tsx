export function GameStrip() {
  return (
    <section>
      <div className="wrap">
        <div className="game reveal">
          <div>
            <h2>Mỗi buổi học đều có phần thưởng</h2>
            <p>
              Giữ streak, gom XP, mở huy hiệu và leo lên các bậc hạng. Học đều mỗi ngày trở thành thói quen bạn muốn duy
              trì.
            </p>
          </div>
          <div>
            <div className="gstat">
              <span className="em">🔥</span>
              <div>
                <div className="big">5 ngày</div>
                <div className="lab">Streak hiện tại — giữ lửa nhé!</div>
              </div>
            </div>
            <div className="gstat">
              <span className="em">⚡</span>
              <div>
                <div className="big">1.240</div>
                <div className="lab">Điểm XP tích lũy tuần này</div>
              </div>
            </div>
            <div className="gstat">
              <span className="em">🏅</span>
              <div>
                <div className="big">8 / 24</div>
                <div className="lab">Huy hiệu đã mở khóa</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
