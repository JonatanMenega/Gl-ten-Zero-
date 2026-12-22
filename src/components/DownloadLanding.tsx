import { useEffect, useState } from "react";
import { ArrowLeft, Download, Smartphone, Share2, MonitorDown, CheckCircle2 } from "lucide-react";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function DownloadLanding() {
  const [prompt,setPrompt]=useState<InstallPrompt|null>(null);
  const [installed,setInstalled]=useState(false);
  const [message,setMessage]=useState("");

  useEffect(()=>{
    const readPrompt=()=>setPrompt((window as Window & {__glutenlacInstallPrompt?:InstallPrompt}).__glutenlacInstallPrompt||null);
    const onAvailable=()=>readPrompt();
    const onInstalled=()=>{setInstalled(true);setPrompt(null);setMessage("GlútenLac instalado com sucesso! Procure o ícone na tela inicial.");};
    readPrompt();
    window.addEventListener("glutenlac:install-prompt-available",onAvailable);
    window.addEventListener("glutenlac:app-installed",onInstalled);
    window.addEventListener("appinstalled",onInstalled);
    return ()=>{
      window.removeEventListener("glutenlac:install-prompt-available",onAvailable);
      window.removeEventListener("glutenlac:app-installed",onInstalled);
      window.removeEventListener("appinstalled",onInstalled);
    };
  },[]);

  async function install() {
    const deferred=(window as Window & {__glutenlacInstallPrompt?:InstallPrompt}).__glutenlacInstallPrompt||prompt;
    if(deferred) {
      try {
        await deferred.prompt();
        const choice=await deferred.userChoice;
        (window as Window & {__glutenlacInstallPrompt?:InstallPrompt}).__glutenlacInstallPrompt=undefined;
        setPrompt(null);
        setMessage(choice.outcome==="accepted"?"Instalação aceita. Aguarde o GlútenLac aparecer na tela inicial.":"Instalação cancelada. Você pode tentar novamente quando o navegador oferecer a opção.");
      } catch {
        setMessage("Não foi possível abrir a instalação agora. Use as instruções do seu dispositivo abaixo.");
      }
      return;
    }
    setMessage("Seu navegador não disponibilizou a instalação automática. Siga o passo a passo do seu dispositivo — não é necessário baixar APK.");
  }

  async function share() {
    const url=window.location.origin;
    try {
      if(navigator.share) await navigator.share({title:"GlútenLac",text:"Instale o GlútenLac e encontre produtos e informações sobre alimentos sem glúten.",url});
      else {await navigator.clipboard.writeText(url);setMessage("Link copiado. Agora é só compartilhar em qualquer rede social.");}
    } catch(error) { if(error instanceof Error && error.name!=="AbortError") setMessage("Não foi possível abrir o compartilhamento."); }
  }

  return <main className="download-landing">
    <header className="download-header"><a href="/" className="download-back"><ArrowLeft size={17}/> Voltar ao GlútenLac</a><img src="/brand-logo.svg" alt="GlútenLac"/></header>
    <section className="download-card">
      <span className="section-kicker">LEVE O GLÚTEN ZERO COM VOCÊ</span>
      <h1>Instale o aplicativo no seu celular.</h1>
      <p className="download-lead">O GlútenLac funciona como aplicativo instalado (PWA) e também continua disponível pela web.</p>
      <button className="download-main-button" type="button" onClick={()=>void install()} disabled={installed}>
        {installed?<CheckCircle2 size={19}/>:<Download size={19}/>}
        {installed?"Aplicativo instalado":prompt?"Instalar agora":"Instalar / adicionar à tela inicial"}
      </button>
      {message&&<p className="download-message" role="status">{message}</p>}
      <div className="download-instructions">
        <article><div className="download-icon"><Smartphone/></div><div><h2>Android — Chrome</h2><ol><li>Abra o GlútenLac no Chrome.</li><li>Toque em “Instalar agora” quando o navegador oferecer a instalação.</li><li>Confirme. O ícone ficará disponível na tela inicial e na lista de aplicativos.</li></ol></div></article>
        <article><div className="download-icon"><Smartphone/></div><div><h2>iPhone — Safari</h2><ol><li>Abra o GlútenLac no Safari.</li><li>Toque em Compartilhar.</li><li>Escolha “Adicionar à Tela de Início” e confirme em “Adicionar”.</li></ol></div></article>
        <article><div className="download-icon"><MonitorDown/></div><div><h2>Computador</h2><ol><li>Abra o GlútenLac no Chrome ou Edge.</li><li>Use “Instalar GlútenLac” na barra de endereço ou no menu do navegador.</li></ol></div></article>
      </div>
      <button className="download-share-button" type="button" onClick={()=>void share()}><Share2 size={17}/> Compartilhar esta página</button>
      <p className="download-note">A instalação exige confirmação do sistema operacional. O iPhone não permite que um site instale um app silenciosamente; no Android compatível, o botão abre diretamente a confirmação nativa. Não é necessário APK.</p>
    </section>
    <footer className="download-footer">GlútenLac · Informação clara. Escolhas conscientes.</footer>
  </main>;
}
