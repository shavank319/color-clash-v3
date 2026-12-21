import "./Button.css";

function Button({ children, variant = "primary", className = "", onClick, disabled = false, type = "button", ...props }) {
  return <button {...props} type={type} className={`btn btn-${variant} ${className}`} onClick={onClick} disabled={disabled}>{children}</button>;
}
export default Button;
