import "./Logo.css";

const COLORS = ["red", "yellow", "green", "blue"];

function Logo({ text = "COLOR CLASH" }) {

  return (
    <div className="logo" aria-label={text}>
      {text.split("").map((letter, index) => {
        if (letter === " ") {
          return <span key={index} className="logo-space" />;
        }

        const colorIndex = text.slice(0, index).replaceAll(" ", "").length;
        const color = COLORS[colorIndex % COLORS.length];

        return (
          <span key={index} className={`logo-letter ${color}`}>
            {letter}
          </span>
        );
      })}
    </div>
  );
}

export default Logo;
