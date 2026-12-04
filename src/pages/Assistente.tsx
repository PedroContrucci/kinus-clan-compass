// M36c — /assistente: o chat em tela inteira. Mesma guarda do Início (sem login → "/").
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { KinuAIChatTela } from "@/components/ai/KinuAIChatTela";

const Assistente = () => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!user && !isLoading) navigate("/"); }, [user, isLoading, navigate]);
  if (!user) return null;
  return <KinuAIChatTela />;
};

export default Assistente;
