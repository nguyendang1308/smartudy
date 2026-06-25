import Link from "next/link";

export function CtaBand() {
  return (
    <section>
      <div className="wrap">
        <div className="cta-band card reveal">
          <h2>Sẵn sàng vào trận?</h2>
          <p>Tạo tài khoản miễn phí và để Luna dẫn bạn đi những bước đầu tiên.</p>
          <Link href="/auth" className="btn btn-neon btn-lg">
            Bắt đầu miễn phí ngay
          </Link>
        </div>
      </div>
    </section>
  );
}
