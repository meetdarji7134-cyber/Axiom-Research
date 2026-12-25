"""Serve the live paper report and poll its collector in the background."""

OPTIMIZER_POLL_SECONDS12=300


def optimizer_poll_delay12(state, now):
    """Wake at the next useful deadline if it precedes the regular poll."""
    deadlines=(state.get('next_eligible_at'),state.get('retry_at'))
    remaining=[value-now for value in deadlines if type(value) in (int,float)
               and math.isfinite(value) and value>now]
    return max(1,min(OPTIMIZER_POLL_SECONDS12,*remaining)) if remaining else OPTIMIZER_POLL_SECONDS12


def collect_until_stopped12(stopped):
    previous=None
    while not stopped.is_set():
        delay=OPTIMIZER_POLL_SECONDS12
        try:
            state=collect_optimizer12()
            delay=optimizer_poll_delay12(state,time.time())
            event=(state['status'],state.get('session'),state.get('attempted_at'),state.get('detail'))
            if event!=previous:
                print('Optimizer collection:',state['status'],state.get('session'),state.get('detail',''),flush=True)
                previous=event
        except (OSError,ValueError,KeyError,TypeError,sqlite3.Error) as error:
            print('Optimizer collection error:',error,flush=True)
        stopped.wait(delay)

def serve_optimizer12(port):
    global HOST,PAGE
    marker=b'<meta name="axiom-live-study" content="optimizer">'
    PAGE=PAGE.replace(b'<title>',marker+b'<title>',1)
    with ThreadingHTTPServer(('127.0.0.1',port),Handler) as server:
        HOST='127.0.0.1:'+str(server.server_port)
        stopped=threading.Event()
        worker=threading.Thread(target=collect_until_stopped12,args=(stopped,),daemon=True)
        worker.start()
        print('Axiom optimizer report: http://'+HOST+'/#optimizer',flush=True)
        try:
            server.serve_forever()
        finally:
            stopped.set()
