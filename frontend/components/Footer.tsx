import { Logo } from "@/components/Logo";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer>
      <div className="wrap foot">
        <a className="brand" href="#top" aria-label="Smartudy">
          <Logo idPrefix="footer" animated={false} />
          <span className="wm">Smartudy</span>
        </a>
        <div className="links">
          <a href="#features">Tính năng</a>
          <a href="#characters">Nhân vật</a>
          <a href="#faq">Hỏi đáp</a>
          <a href="#">Điều khoản</a>
        </div>
        <div className="copy">
          © <span id="yr">{year}</span> Smartudy. Học thông minh hơn mỗi ngày.
        </div>
      </div>
    </footer>
  );
}
