import "./Contact.css";
import banner from '../../assets/banner.png'

export default function Contact() {
  return (
    <div className="contact page">
      <div>
        <div>
          <h1>Contact</h1>
          <div className="hex-border">
            <img
              src={banner}
              className="hidden md:block"
              alt="banner"
            />
          </div>
          <p>
            The best way to contact us is via the <a>Discord</a>.
          </p>
          <br />
          <p>
            Otherwise, you can contact us via email: placholder@placeholder.com
          </p>
        </div>

        <div className="image-shell">
          <img
            src={banner}
            className="hidden md:block"
            alt="banner"
          />
        </div>
      </div>
    </div>
  );
}
