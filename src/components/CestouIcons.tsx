import React from "react";

interface IconProps {
  className?: string;
  size?: number;
}

const BaseIconImg: React.FC<{ src: string; alt: string; size: number; className?: string }> = ({
  src,
  alt,
  size,
  className = "",
}) => (
  <img
    src={src}
    alt={alt}
    width={size}
    height={size}
    style={{ width: size, height: size }}
    className={`rounded-full object-cover select-none ${className}`}
  />
);

/** Logomarca oficial Cestou */
export const CestouLogo: React.FC<IconProps> = ({ className = "", size = 48 }) => (
  <img
    src="./icones/logo.png"
    alt="Logo Cestou"
    style={{ height: size, width: "auto" }}
    className={`object-contain select-none ${className}`}
  />
);

export const IconHome: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/home.jpg" alt="Home" size={size} className={className} />
);

export const IconIrAsCompras: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/compras.png" alt="Ir às Compras" size={size} className={className} />
);

export const IconDespensa: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/despensa.jpg" alt="Despensa" size={size} className={className} />
);

export const IconCompraCompartilhada: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/compartilhada.jpg" alt="Compra Compartilhada" size={size} className={className} />
);

export const IconCardapio: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/cardapio.png" alt="Cardápio" size={size} className={className} />
);

export const IconCardapioEspecial: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/cardapio-especial.png" alt="Cardápio Especial" size={size} className={className} />
);

export const IconCustoKg: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/custo-kg.jpg" alt="Custo por Kg" size={size} className={className} />
);

export const IconNotaFiscal: React.FC<IconProps> = ({ size = 54, className }) => (
  <BaseIconImg src="./icones/nota-fiscal.jpg" alt="Nota Fiscal" size={size} className={className} />
);
