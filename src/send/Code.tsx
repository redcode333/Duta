import qrcode from "qrcode-generator";
import { useMemo } from "react";

export function Code({ url, label }: { url: string; label: string }) {
  const image = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    return qr.createDataURL(5, 12);
  }, [url]);
  return <img className="qr" src={image} alt={label} />;
}
