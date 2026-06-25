import Link from "next/link";
import { Logo } from "@/components/Logo";

export function Nav() {
  return (
    <header className="nav">
      <div className="wrap nav-in">
        <a className="brand" href="#top" aria-label="Smartudy">
          <Logo idPrefix="nav" />
          <span className="wm">Smartudy</span>
        </a>
        <nav className="nav-links" aria-label="Chính">
          <a href="#how">Cách hoạt động</a>
          <a href="#features">Tính năng</a>
          <a href="#characters">Nhân vật</a>
          <a href="#faq">Hỏi đáp</a>
        </nav>
        <div className="nav-cta">
          <Link href="/auth" className="btn btn-ghost" style={{ padding: "11px 18px" }}>
            Đăng nhập
          </Link>
          <Link href="/auth" className="btn btn-neon" style={{ padding: "11px 22px" }}>
            Bắt đầu
          </Link>
        </div>
      </div>
    </header>
  );
}
