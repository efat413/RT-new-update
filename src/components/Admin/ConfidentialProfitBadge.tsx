import React, { useState } from 'react';
import { TrendingDown, TrendingUp, Eye, EyeOff } from 'lucide-react';

export interface ConfidentialProfitBadgeProps {
  profitVal: number;
}

export const ConfidentialProfitBadge: React.FC<ConfidentialProfitBadgeProps> = ({ profitVal }) => {
  const [isVisible, setIsVisible] = useState(false);

  const toggleVisibility = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsVisible((prev) => !prev);
  };

  const isLoss = profitVal < 0;

  return (
    <span
      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border flex items-center gap-1 font-mono select-none ${
        isLoss
          ? 'bg-rose-100 text-rose-800 border-rose-200'
          : 'bg-emerald-100 text-emerald-800 border-emerald-200'
      }`}
    >
      {isLoss ? (
        <TrendingDown className="w-3 h-3 text-rose-600 shrink-0" />
      ) : (
        <TrendingUp className="w-3 h-3 text-emerald-600 shrink-0" />
      )}
      <button
        type="button"
        onClick={toggleVisibility}
        className={`p-0.5 rounded focus:outline-hidden focus:ring-1 transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer ${
          isLoss
            ? 'text-rose-700 hover:text-rose-950 hover:bg-rose-200/70 focus:ring-rose-500'
            : 'text-emerald-700 hover:text-emerald-950 hover:bg-emerald-200/70 focus:ring-emerald-500'
        }`}
        title={isVisible ? (isLoss ? 'Hide loss' : 'Hide profit') : isLoss ? 'Show loss' : 'Show profit'}
        aria-label={isVisible ? (isLoss ? 'Hide loss' : 'Hide profit') : isLoss ? 'Show loss' : 'Show profit'}
      >
        {isVisible ? (
          <EyeOff className={`w-3 h-3 ${isLoss ? 'text-rose-700' : 'text-emerald-700'}`} />
        ) : (
          <Eye className={`w-3 h-3 ${isLoss ? 'text-rose-600' : 'text-emerald-600'}`} />
        )}
      </button>
      <span>
        {isLoss ? 'Loss: ' : 'Profit: '}
        {isVisible
          ? isLoss
            ? `-৳${Math.abs(profitVal).toLocaleString()}`
            : `৳${profitVal.toLocaleString()}`
          : '••••'}
      </span>
    </span>
  );
};
