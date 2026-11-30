import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { gameAction } from '@/api/gameActions';
import { Badge } from "@/components/ui/badge";
import TurnClock from '@/components/games/TurnClock.jsx';

// Board: 64-element array. null | {color:'r'|'w', king:bool}
// Playable = dark squares: (row+col) % 2 === 1
// Red (player1) starts top (rows 0-2), moves DOWNWARD (increasing row)
// White (player2) starts bottom (rows 5-7), moves UPWARD (decreasing row)

function initBoard(){
  const b=Array(64).fill(null);
  for(let r=0;r<3;r++)for(let c=0;c<8;c++)
    if((r+c)%2===1)b[r*8+c]={color:'r',king:false};
  for(let r=5;r<8;r++)for(let c=0;c<8;c++)
    if((r+c)%2===1)b[r*8+c]={color:'w',king:false};
  return b;
}

function getJumps(board,pos,color){
  const r=Math.floor(pos/8),c=pos%8,piece=board[pos];
  const dirs=[];
  if(color==='r'||piece?.king) dirs.push([1,-1],[1,1]);
  if(color==='w'||piece?.king) dirs.push([-1,-1],[-1,1]);
  return dirs.flatMap(([dr,dc])=>{
    const mr=r+dr,mc=c+dc,lr=r+2*dr,lc=c+2*dc;
    if(lr<0||lr>=8||lc<0||lc>=8)return[];
    const mid=mr*8+mc,land=lr*8+lc;
    if(board[mid]?.color&&board[mid].color!==color&&!board[land])
      return[{from:pos,to:land,cap:mid}];
    return[];
  });
}

function getSimpleMoves(board,pos,color){
  const r=Math.floor(pos/8),c=pos%8,piece=board[pos];
  const dirs=[];
  if(color==='r'||piece?.king) dirs.push([1,-1],[1,1]);
  if(color==='w'||piece?.king) dirs.push([-1,-1],[-1,1]);
  return dirs.flatMap(([dr,dc])=>{
    const nr=r+dr,nc=c+dc;
    if(nr>=0&&nr<8&&nc>=0&&nc<8&&!board[nr*8+nc])
      return[{from:pos,to:nr*8+nc,cap:null}];
    return[];
  });
}

function getAllMoves(board,color){
  const jumps=[];
  for(let i=0;i<64;i++)
    if(board[i]?.color===color) jumps.push(...getJumps(board,i,color));
  if(jumps.length) return jumps;
  const moves=[];
  for(let i=0;i<64;i++)
    if(board[i]?.color===color) moves.push(...getSimpleMoves(board,i,color));
  return moves;
}

const PIECE_COLORS={
  r:{bg:'bg-red-500',border:'border-red-300',ring:'ring-red-400',shadow:'shadow-red-900/60',text:'text-red-100'},
  w:{bg:'bg-stone-100',border:'border-stone-300',ring:'ring-stone-200',shadow:'shadow-stone-900/40',text:'text-stone-600'},
};

export default function CheckersGame({room,currentUser,opponent,onGameEnd}){
  const isP1=room?.player1_id===currentUser?.id;
  const myColor=isP1?'r':'w';
  const [board,setBoard]=useState(initBoard());
  const [selected,setSelected]=useState(null);
  const [validDests,setValidDests]=useState([]);
  const [myTurn,setMyTurn]=useState(false);
  const [result,setResult]=useState(null);
  const [chainFrom,setChainFrom]=useState(null);
  const [busy,setBusy]=useState(false);
  const settledRef=useRef(false);
  const onGameEndRef=useRef(onGameEnd);
  onGameEndRef.current=onGameEnd;

  const pieceCount=c=>board.filter(x=>x?.color===c).length;

  const applyRoom=(row)=>{
    let s=null;try{s=row.game_state?JSON.parse(row.game_state):null;}catch{}
    const nb=s?.board??board;
    const chain=s?.chain??null;
    const mine=row.status==='active'&&row.current_turn===currentUser?.id;
    setBoard(nb);
    setMyTurn(mine);
    setChainFrom(chain);
    if(mine&&chain!==null){
      setSelected(chain);setValidDests(getJumps(nb,chain,myColor).map(m=>m.to));
    } else {
      setSelected(null);setValidDests([]);
    }
    if(row.status==='finished'){
      const won=row.winner_id===currentUser?.id;
      setResult(won?'win':'loss');
      if(!settledRef.current){
        settledRef.current=true;
        onGameEndRef.current?.(won,false);
      }
    }
  };

  useEffect(()=>{
    if(room?.id)applyRoom(room);
  },[room]);

  const handleClick=async(idx)=>{
    if(!myTurn||result||busy)return;
    const cell=board[idx];

    if(cell?.color===myColor&&(!chainFrom||chainFrom===idx)){
      const globalJumps=[];
      for(let i=0;i<64;i++)if(board[i]?.color===myColor)globalJumps.push(...getJumps(board,i,myColor));
      const forThis=globalJumps.length
        ?getJumps(board,idx,myColor)
        :getSimpleMoves(board,idx,myColor);
      if(forThis.length){setSelected(idx);setValidDests(forThis.map(m=>m.to));}
      return;
    }

    if(selected===null||!validDests.includes(idx)){
      setSelected(null);setValidDests([]);
      return;
    }

    setBusy(true);
    try{
      const res=await gameAction(room.id,'move',{from:selected,to:idx});
      applyRoom(res.room);
    }catch(e){
      toast.error(e.message);
    }finally{
      setBusy(false);
    }
  };

  const pc=PIECE_COLORS;

  return(
    <div className="space-y-3">
      <TurnClock room={room} />
      {/* Score header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="flex gap-0.5">
            {Array.from({length:pieceCount('r')}).slice(0,6).map((_,i)=>(
              <div key={i} className="w-2 h-2 rounded-full bg-red-500"/>
            ))}
            {pieceCount('r')>6&&<span className="text-red-500 text-[9px] font-bold">+{pieceCount('r')-6}</span>}
          </div>
          <span className={`text-sm font-semibold ${myColor==='r'?'text-red-500':'text-slate-500'}`}>
            {myColor==='r'?(currentUser?.game_nick||currentUser?.display_name||currentUser?.full_name||'Ty'):(opponent?.game_nick||opponent?.display_name||opponent?.full_name||'Przeciwnik')}
          </span>
          {myColor==='r'&&myTurn&&!result&&<Badge className="bg-red-600 text-white text-[10px] animate-pulse">Twój ruch</Badge>}
        </div>
        <span className="text-slate-600 text-xs font-bold">VS</span>
        <div className="flex items-center gap-2 flex-row-reverse">
          <div className="flex gap-0.5">
            {Array.from({length:pieceCount('w')}).slice(0,6).map((_,i)=>(
              <div key={i} className="w-2 h-2 rounded-full bg-stone-200"/>
            ))}
            {pieceCount('w')>6&&<span className="text-stone-400 text-[9px] font-bold">+{pieceCount('w')-6}</span>}
          </div>
          <span className={`text-sm font-semibold ${myColor==='w'?'text-slate-900':'text-slate-500'}`}>
            {myColor==='w'?(currentUser?.game_nick||currentUser?.display_name||currentUser?.full_name||'Ty'):(opponent?.game_nick||opponent?.display_name||opponent?.full_name||'Przeciwnik')}
          </span>
          {myColor==='w'&&myTurn&&!result&&<Badge className="bg-stone-400 text-black text-[10px] animate-pulse">Twój ruch</Badge>}
        </div>
      </div>

      {/* Board */}
      <div
        className="grid grid-cols-8 mx-auto rounded-lg overflow-hidden border-4 border-amber-900/60 shadow-2xl select-none"
        style={{width:'min(360px,100%)',aspectRatio:'1'}}
      >
        {Array.from({length:64},(_,raw)=>{
          const idx=myColor==='w'?63-raw:raw; // flip board for white player
          const r=Math.floor(idx/8),c=idx%8;
          const isDark=(r+c)%2===1;
          const piece=board[idx];
          const isSel=selected===idx;
          const isValid=validDests.includes(idx);
          return(
            <div
              key={raw}
              onClick={()=>isDark&&handleClick(idx)}
              className={`relative flex items-center justify-center transition-colors
                ${isDark?'bg-amber-900':'bg-amber-100'}
                ${isSel?'!bg-amber-600':''}
                ${isValid&&isDark?'!bg-amber-700/80':''}
              `}
              style={{aspectRatio:'1'}}
            >
              {isValid&&!piece&&(
                <div className="w-[35%] h-[35%] rounded-full bg-amber-300/60 pointer-events-none"/>
              )}
              {isValid&&piece&&(
                <div className="absolute inset-[2px] rounded border-2 border-amber-300/70 pointer-events-none z-10"/>
              )}
              {piece&&(
                <div
                  className={`relative flex items-center justify-center rounded-full shadow-lg transition-transform
                    ${pc[piece.color].bg} ${pc[piece.color].shadow}
                    ${isSel?'scale-110 ring-2 '+pc[piece.color].ring:''}
                    ${isDark&&myTurn&&!result&&piece.color===myColor?'hover:scale-105 cursor-pointer':''}
                  `}
                  style={{width:'76%',height:'76%',
                    boxShadow:piece.color==='r'
                      ?'inset 0 -3px 6px rgba(0,0,0,0.4),inset 0 3px 6px rgba(255,100,100,0.3)'
                      :'inset 0 -3px 6px rgba(0,0,0,0.2),inset 0 3px 6px rgba(255,255,255,0.5)'
                  }}
                >
                  {/* Inner circle highlight */}
                  <div className={`absolute inset-[20%] rounded-full opacity-40
                    ${piece.color==='r'?'bg-red-300':'bg-white'}`}/>
                  {piece.king&&(
                    <span className={`text-base leading-none z-10 ${pc[piece.color].text}`}>♛</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {result&&(
        <div className="text-center py-1">
          <p className="text-lg font-bold text-slate-900">
            {result==='win'?'🏆 Wygrałeś!':'💀 Przegrałeś!'}
          </p>
        </div>
      )}
    </div>
  );
}
