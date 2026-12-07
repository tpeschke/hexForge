"use client";
import "./tryYourself.css";

export default function TryYourself() {
  const scrollToEditor = () => {
    const scrollElement = document.getElementById("example-editor");
    if (scrollElement) {
      const { top } = scrollElement.getBoundingClientRect();
      window.scrollTo({
        behavior: "smooth",
        top: top + (window.scrollY || document.documentElement.scrollTop) - 65,
      });
    }
  };

  return (
    <div className="try-yourself">
      <button onClick={scrollToEditor}>Try For Yourself</button>
      <div id="example-editor" className="example-editor">
        <h2>Example Editor</h2>
        <p>I'll do this when I merge the two repos</p>
      </div>
    </div>
  );
}
