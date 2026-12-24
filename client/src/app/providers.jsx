import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "../modules/auth/context/AuthContext.jsx";

export default function Providers({ children }) {
  return (
    <BrowserRouter>
      <AuthProvider>{children}</AuthProvider>
    </BrowserRouter>
  );
}
