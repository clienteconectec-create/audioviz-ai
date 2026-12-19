
import React, { useRef } from 'react';

interface AudioUploaderProps {
  onFileSelect: (file: File) => void;
  disabled: boolean;
}

const AudioUploader: React.FC<AudioUploaderProps> = ({ onFileSelect, disabled }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (disabled) return;
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('audio/')) {
      onFileSelect(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !disabled) {
      onFileSelect(file);
    }
  };

  return (
    <div 
      className={`w-full max-w-2xl mx-auto p-8 border-2 border-dashed rounded-2xl transition-all ${
        disabled 
        ? 'border-gray-700 bg-gray-900/50 cursor-not-allowed' 
        : 'border-blue-500/50 hover:border-blue-400 bg-blue-500/5 cursor-pointer'
      }`}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={() => !disabled && fileInputRef.current?.click()}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        className="hidden" 
        accept="audio/*"
        onChange={handleFileChange}
      />
      <div className="flex flex-col items-center justify-center text-center space-y-4">
        <div className="w-16 h-16 bg-blue-500/20 rounded-full flex items-center justify-center">
          <i className="fa-solid fa-cloud-arrow-up text-2xl text-blue-400"></i>
        </div>
        <div>
          <h3 className="text-xl font-semibold mb-1">Upload seu Áudio</h3>
          <p className="text-gray-400 text-sm">Arraste seu arquivo MP3, WAV ou m4a aqui ou clique para buscar</p>
        </div>
        <div className="text-xs text-gray-500 font-mono">
          Suporta podcasts, músicas, narrações ou efeitos sonoros
        </div>
      </div>
    </div>
  );
};

export default AudioUploader;
