import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { gameAction } from '@/api/gameActions';
import { Badge } from "@/components/ui/badge";
import TurnClock from '@/components/games/TurnClock.jsx';

const SYMBOLS = {
  K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',
  k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟',
};

const isW = p => p && p === p.toUpperCase();
const isB = p => p && p === p.toLowerCase();
const color = p => p ? (isW(p) ? 'w' : 'b') : null;
const sameColor = (a,b) => a && b && isW(a) === isW(b);

function pseudoMoves(board, from) {
  const p = board[from]; if (!p) return [];
  const r = Math.floor(from/8), c = from%8, moves = [];
  const add = to => { if (to>=0&&to<64&&!sameColor(p,board[to])) moves.push(to); };
  const slide = (dr,dc) => {
    let nr=r+dr,nc=c+dc;
    while(nr>=0&&nr<8&&nc>=0&&nc<8){
      const to=nr*8+nc;
      if(sameColor(p,board[to])) break;
      moves.push(to);
      if(board[to]) break;
      nr+=dr;nc+=dc;
    }
  };
  const t = p.toLowerCase();
  if(t==='r'){slide(0,1);slide(0,-1);slide(1,0);slide(-1,0);}
  else if(t==='b'){slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(t==='q'){slide(0,1);slide(0,-1);slide(1,0);slide(-1,0);slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(t==='n'){
    [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc])=>{
      const nr=r+dr,nc=c+dc;
      if(nr>=0&&nr<8&&nc>=0&&nc<8) add(nr*8+nc);
    });
  }
  else if(t==='k'){
    [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].forEach(([dr,dc])=>{
      const nr=r+dr,nc=c+dc;
      if(nr>=0&&nr<8&&nc>=0&&nc<8) add(nr*8+nc);
    });
  }
  else if(t==='p'){
    const dir=isW(p)?-1:1, startRow=isW(p)?6:1;
    const fwd=from+dir*8;
    if(fwd>=0&&fwd<64&&!board[fwd]){
      moves.push(fwd);
      if(r===startRow&&!board[from+dir*16]) moves.push(from+dir*16);
    }
    [-1,1].forEach(dc=>{
      const nc2=c+dc;
      if(nc2>=0&&nc2<8){const to=(r+dir)*8+nc2;if(board[to]&&!sameColor(p,board[to]))moves.push(to);}
    });
  }
  return moves;
}

function attackMoves(board,from){
  const p=board[from];if(!p)return[];
  const r=Math.floor(from/8),c=from%8,moves=[];
  const t=p.toLowerCase();
  if(t==='p'){
    const dir=isW(p)?-1:1;
    [-1,1].forEach(dc=>{const nc=c+dc;if(nc>=0&&nc<8){const to=(r+dir)*8+nc;moves.push(to);}});
    return moves;
  }
  return pseudoMoves(board,from);
}

function isSquareAttacked(board,sq,byColor){
  for(let i=0;i<64;i++){
    const p=board[i];
    if(!p||(byColor==='w'&&!isW(p))||(byColor==='b'&&!isB(p)))continue;
    if(attackMoves(board,i).includes(sq))return true;
  }
  return false;
}

function inCheck(board,col){
  const king=col==='w'?'K':'k';
  const kp=board.indexOf(king);
  return kp>=0&&isSquareAttacked(board,kp,col==='w'?'b':'w');
}

function legalMoves(board,from){
  const p=board[from];if(!p)return[];
  const col=color(p);
  return pseudoMoves(board,from).filter(to=>{
    const nb=[...board];
    nb[to]=nb[from];nb[from]=null;
    if(nb[to]==='P'&&to<8)nb[to]='Q';
    if(nb[to]==='p'&&to>=56)nb[to]='q';
    return !inCheck(nb,col);
  });
}

const COL_LABELS=['a','b','c','d','e','f','g','h'];
const ROW_LABELS=['8','7','6','5','4','3','2','1'];

export default function ChessGame({room,currentUser,opponent,onGameEnd}){
  const isP1=room?.player1_id===currentUser?.id;
  const myColor=isP1?'w':'b';
  const [board,setBoard]=useState(null);
  const [selected,setSelected]=useState(null);
  const [moves,setMoves]=useState([]);
  const [myTurn,setMyTurn]=useState(false);
  const [status,setStatus]=useState(null);
  const [lastMove,setLastMove]=useState(null);
  const [busy,setBusy]=useState(false);
  const settledRef=useRef(false);
  const onGameEndRef=useRef(onGameEnd);
  onGameEndRef.current=onGameEnd;

  const applyRoom=(row)=>{
    let s=null;try{s=row.game_state?JSON.parse(row.game_state):null;}catch{}
    if(s?.board){setBoard(s.board);setLastMove(s.lastMove||null);}
    setMyTurn(row.status==='active'&&row.current_turn===currentUser?.id);
    setStatus(s?.gameOver||(s?.check===myColor?'check':null));
    if(row.status==='finished'&&!settledRef.current){
      settledRef.current=true;
      const isDraw=!row.winner_id;
      onGameEndRef.current?.(!isDraw&&row.winner_id===currentUser?.id,isDraw);
    }
  };

  useEffect(()=>{
    if(room?.id)applyRoom(room);
  },[room]);

  const handleSquare=async(idx)=>{
    if(!myTurn||busy||status==='checkmate'||status==='stalemate')return;
    const p=board[idx];

    if(p&&color(p)===myColor&&(!selected||selected!==idx)){
      const m=legalMoves(board,idx);
      setSelected(idx);setMoves(m);return;
    }
    if(selected!==null&&moves.includes(idx)){
      setBusy(true);
      try{
        const res=await gameAction(room.id,'move',{from:selected,to:idx});
        applyRoom(res.room);
      }catch(e){
        toast.error(e.message);
      }finally{
        setBusy(false);
        setSelected(null);setMoves([]);
      }
    } else {
      setSelected(null);setMoves([]);
    }
  };

  if(!board)return null;

  const displayIndices=myColor==='b'
    ?Array.from({length:64},(_,i)=>63-i)
    :Array.from({length:64},(_,i)=>i);

  const myKingIdx=board.indexOf(myColor==='w'?'K':'k');
  const inCheckNow=myKingIdx>=0&&isSquareAttacked(board,myKingIdx,myColor==='w'?'b':'w');

  return(
    <div className="space-y-3">
      <TurnClock room={room} />
      <div className="flex items-center justify-between text-xs px-1">
        <div className="flex items-center gap-2">
          <div className={`w-4 h-4 rounded border-2 ${myColor==='w'?'bg-stone-100 border-stone-400':'bg-stone-800 border-stone-500'}`}/>
          <span className="text-slate-600 font-medium">{currentUser?.game_nick||currentUser?.display_name||currentUser?.full_name||'Ty'}</span>
          <span className="text-slate-500">({myColor==='w'?'Białe':'Czarne'})</span>
          {myTurn&&status!=='checkmate'&&status!=='stalemate'&&<Badge className="bg-emerald-600 text-white text-[10px] animate-pulse">Twój ruch</Badge>}
          {inCheckNow&&<Badge className="bg-red-600 text-white text-[10px] animate-pulse">SZACH!</Badge>}
        </div>
        <span className="text-slate-600 font-bold text-xs">VS</span>
        <div className="flex items-center gap-2 flex-row-reverse">
          <div className={`w-4 h-4 rounded border-2 ${myColor==='b'?'bg-stone-100 border-stone-400':'bg-stone-800 border-stone-500'}`}/>
          <span className="text-slate-600 font-medium">{opponent?.game_nick||opponent?.display_name||opponent?.full_name||'Przeciwnik'}</span>
          {!myTurn&&status!=='checkmate'&&status!=='stalemate'&&<Badge className="bg-slate-600 text-slate-900 text-[10px] animate-pulse">Ruch</Badge>}
        </div>
      </div>

      <div className="relative mx-auto select-none" style={{width:'min(360px,100%)',aspectRatio:'1'}}>
        <div className="absolute -left-4 top-0 h-full flex flex-col justify-around pointer-events-none">
          {(myColor==='b'?[...ROW_LABELS].reverse():ROW_LABELS).map(l=>(
            <span key={l} className="text-[9px] text-slate-500 leading-none">{l}</span>
          ))}
        </div>
        <div className="absolute -bottom-4 left-0 w-full flex justify-around pointer-events-none">
          {(myColor==='b'?[...COL_LABELS].reverse():COL_LABELS).map(l=>(
            <span key={l} className="text-[9px] text-slate-500">{l}</span>
          ))}
        </div>

        <div className="grid grid-cols-8 w-full h-full border-2 border-stone-600 rounded overflow-hidden shadow-2xl">
          {displayIndices.map(idx=>{
            const r=Math.floor(idx/8),c=idx%8;
            const isLight=(r+c)%2===0;
            const piece=board[idx];
            const isSel=selected===idx;
            const isLM=lastMove&&(lastMove.from===idx||lastMove.to===idx);
            const isValid=moves.includes(idx);
            const isKingInCheck=idx===myKingIdx&&inCheckNow;
            return(
              <div
                key={idx}
                onClick={()=>handleSquare(idx)}
                className={`relative flex items-center justify-center cursor-pointer transition-colors
                  ${isLight?'bg-stone-200':'bg-stone-700'}
                  ${isSel?'!bg-yellow-400/70':''}
                  ${isLM&&!isSel?'!bg-yellow-300/30':''}
                  ${isKingInCheck?'!bg-red-500/60':''}
                `}
                style={{aspectRatio:'1'}}
              >
                {isValid&&(
                  <div className={`absolute ${board[idx]?'inset-0 border-2 border-emerald-400/70 rounded':'w-[35%] h-[35%] rounded-full bg-emerald-500/50'} pointer-events-none z-10`}/>
                )}
                {piece&&(
                  <span
                    className={`text-[calc(min(44px,4.5vw))] leading-none select-none z-20
                      ${isW(piece)?'text-stone-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]':'text-stone-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]'}
                    `}
                    style={{filter:isW(piece)?'drop-shadow(0 0 1px rgba(0,0,0,0.8))':'none'}}
                  >
                    {SYMBOLS[piece]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {status&&(
        <div className="text-center py-2">
          <p className="text-lg font-bold text-slate-900">
            {status==='checkmate'?(inCheck(board,myColor)?'☠️ Przegrałeś — szach-mat!':'🏆 Wygrałeś — szach-mat!')
            :status==='stalemate'?'🤝 Pat — remis!'
            :status==='check'?'⚠️ Jesteś w szachu!':''}
          </p>
        </div>
      )}
    </div>
  );
}
