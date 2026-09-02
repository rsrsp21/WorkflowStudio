import Image from 'next/image';
import Link from 'next/link';

export default function ProductFooter() {
  return (
    <footer className="dash-product-footer">
      <Link className="dash-footer-brand" href="/studio"><Image src="/workflow-studio-logo.png" alt="" width={44} height={26} /><span>Workflow Studio</span></Link>
      <p>© Endava. All Rights Reserved.</p>
      <a className="dash-footer-endava" href="https://www.endava.com/" target="_blank" rel="noreferrer" aria-label="Endava" />
    </footer>
  );
}
