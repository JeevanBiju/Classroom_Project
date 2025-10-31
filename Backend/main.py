from fastapi import FastAPI, UploadFile, File, Form
import logging
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import base64
from config.config import AppConfig, CVConfig
import uvicorn
import os

# Fix OpenMP duplicate library issue (MUST be before importing torch/ultralytics)
os.environ['KMP_DUPLICATE_LIB_OK'] = 'TRUE'

from LLM.llm_manager import LLMManager
from Database.db import Database
from Backend.grader import grade_mcq, grade_short_answer, grade_descriptive
from fastapi import HTTPException
import uuid
import random

app = FastAPI(title="Classroom Tutor AI - Backend")

# configure simple logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger('backend')

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# serve snapshots for frontend
snap_dir = os.path.join(os.getcwd(), 'snapshots')
os.makedirs(snap_dir, exist_ok=True)
app.mount('/snapshots', StaticFiles(directory=snap_dir), name='snapshots')

# load config from YAML
DEFAULT_PROCESS_SEC = CVConfig.process_sec()


# init components (singletons for prototype)
_db = None
_llm = None


def get_db():
    global _db
    if _db is None:
        _db = Database.from_env()
    return _db


def get_llm():
    global _llm
    if _llm is None:
        _llm = LLMManager.from_env()
    return _llm


@app.post('/upload_notes')
async def upload_notes(course: str = Form(...), file: UploadFile = File(...)):
    logger.info(f"=== UPLOAD_NOTES endpoint hit ===")
    logger.info(f"Course: {course}")
    logger.info(f"File: {file.filename} (size: {file.size if hasattr(file, 'size') else 'unknown'})")
    
    try:
        # save uploaded file
        os.makedirs('uploads', exist_ok=True)
        dest = os.path.join('uploads', file.filename)
        logger.info(f"Saving file to: {dest}")
        
        with open(dest, 'wb') as f:
            content = await file.read()
            f.write(content)
        
        logger.info(f"File saved successfully. Size: {len(content)} bytes")
        
        # trigger question bank generation (synchronous for prototype)
        logger.info("Initializing LLM and Database...")
        llm = get_llm()
        db = get_db()
        
        logger.info(f"Starting question bank generation from {file.filename}...")
        logger.info("This may take 30-90 seconds depending on file size...")
        
        qbank_raw = llm.generate_question_bank_from_file(dest, course)
        
        logger.info(f"Question bank generated successfully!")
        logger.info(f"Generated: {len(qbank_raw.get('multiple_choice', []))} MCQ, {len(qbank_raw.get('very_short', []))} short, {len(qbank_raw.get('descriptive', []))} descriptive")
        
        # Save to MongoDB
        logger.info("Saving question bank to MongoDB...")
        qid = db.save_normalized_qbank(course, qbank_raw)
        logger.info(f"Question bank saved with ID: {qid}")
        
        return JSONResponse({
            'status': 'ok', 
            'question_bank_id': qid,
            'stats': {
                'multiple_choice': len(qbank_raw.get('multiple_choice', [])),
                'very_short': len(qbank_raw.get('very_short', [])),
                'descriptive': len(qbank_raw.get('descriptive', []))
            }
        })
        
    except Exception as e:
        logger.exception("Error in upload_notes endpoint")
        raise HTTPException(status_code=500, detail=f"Error processing file: {str(e)}")


@app.get('/list_question_banks')
def list_qbanks():
    db = get_db()
    banks = db.list_question_banks()
    return JSONResponse({'qbanks': banks})


@app.get('/get_question_bank/{qbank_id}')
def get_question_bank(qbank_id: str):
    db = get_db()
    q = db.get_qbank(qbank_id)
    if not q:
        raise HTTPException(status_code=404, detail='Question bank not found')
    # Return the question bank data
    return JSONResponse(q.get('qbank', {}))


@app.put('/update_question_bank/{qbank_id}')
def update_question_bank_endpoint(qbank_id: str, payload: dict):
    """Update question bank data"""
    try:
        db = get_db()
        
        # Allow updating course and qbank fields
        update_data = {}
        if 'course' in payload:
            update_data['course'] = payload['course']
        if 'qbank' in payload:
            update_data['qbank'] = payload['qbank']
        
        if not update_data:
            return JSONResponse({'error': 'No valid fields to update'}, status_code=400)
        
        success = db.update_question_bank(qbank_id, update_data)
        
        if success:
            return JSONResponse({'message': 'Question bank updated successfully'})
        else:
            return JSONResponse({'error': 'Question bank not found or not updated'}, status_code=404)
    except Exception as e:
        logger.error(f"Error updating question bank: {e}")
        import traceback
        traceback.print_exc()
        return JSONResponse({'error': str(e)}, status_code=500)


@app.delete('/delete_question_bank/{qbank_id}')
def delete_question_bank_endpoint(qbank_id: str):
    """Delete a question bank by ID"""
    try:
        db = get_db()
        success = db.delete_question_bank(qbank_id)
        
        if success:
            return JSONResponse({'message': 'Question bank deleted successfully'})
        else:
            return JSONResponse({'error': 'Question bank not found'}, status_code=404)
    except Exception as e:
        logger.error(f"Error deleting question bank: {e}")
        import traceback
        traceback.print_exc()
        return JSONResponse({'error': str(e)}, status_code=500)


@app.post('/grade_descriptive')
async def score_answer(payload: dict):
    """Score a descriptive answer using similarity matching"""
    user_answer = payload.get('user_answer', '')
    correct_answer = payload.get('correct_answer', '')
    question = payload.get('question', '')
    
    logger.info(f"Scoring answer for question: {question[:50]}...")
    
    # Use the grader to calculate similarity score
    result = grade_descriptive(user_answer, correct_answer)
    
    logger.info(f"Score: {result['score']}%")
    
    return JSONResponse({
        'score': result['score'],
        'comment': result['comment']
    })


@app.post('/log_student_answer')
async def log_student_answer(payload: dict):
    """Log a student's answer to the database (DEPRECATED - use /save_session instead)"""
    from datetime import datetime
    
    student_name = payload.get('student_name')
    question = payload.get('question')
    student_answer = payload.get('student_answer')
    correct_answer = payload.get('correct_answer')
    is_correct = payload.get('is_correct')
    score = payload.get('score', 0)  # For descriptive answers
    question_type = payload.get('question_type')
    
    if not student_name or not question:
        return JSONResponse({'error': 'Missing required fields'}, status_code=400)
    
    answer_data = {
        'question': question,
        'student_answer': student_answer,
        'correct_answer': correct_answer,
        'is_correct': is_correct,
        'score': score,
        'question_type': question_type,
        'timestamp': datetime.now()
    }
    
    db = get_db()
    db.add_or_update_student(student_name, answer_data)
    
    logger.info(f"Logged answer for student: {student_name}, correct: {is_correct}")
    
    return JSONResponse({'success': True, 'message': 'Answer logged successfully'})


@app.post('/save_session')
async def save_session(payload: dict):
    """Save all answers from a student session at once"""
    from datetime import datetime
    
    student_name = payload.get('student_name')
    answers = payload.get('answers', [])
    
    if not student_name:
        logger.error("save_session: Missing student_name")
        return JSONResponse({'error': 'Missing student_name'}, status_code=400)
    
    if not answers or len(answers) == 0:
        logger.error(f"save_session: No answers for student {student_name}")
        return JSONResponse({'error': 'No answers to save'}, status_code=400)
    
    logger.info(f"Saving session for student: {student_name}, answers: {len(answers)}")
    
    try:
        db = get_db()
        
        # Convert ISO string timestamps to datetime objects
        for answer in answers:
            if 'timestamp' in answer and isinstance(answer['timestamp'], str):
                try:
                    # Handle both 'Z' and '+00:00' timezone formats
                    timestamp_str = answer['timestamp'].replace('Z', '+00:00')
                    answer['timestamp'] = datetime.fromisoformat(timestamp_str)
                except Exception as e:
                    logger.warning(f"Could not parse timestamp '{answer['timestamp']}': {e}")
                    answer['timestamp'] = datetime.now()
        
        # Add each answer to the student record
        for i, answer in enumerate(answers):
            try:
                db.add_or_update_student(student_name, answer)
                logger.debug(f"Added answer {i+1}/{len(answers)} for {student_name}")
            except Exception as e:
                logger.error(f"Error adding answer {i+1} for {student_name}: {e}")
                raise
        
        logger.info(f"Session saved successfully for {student_name}")
        
        return JSONResponse({
            'success': True, 
            'message': f'Session saved successfully',
            'student_name': student_name,
            'answers_saved': len(answers)
        })
    
    except Exception as e:
        logger.error(f"Error saving session for {student_name}: {e}")
        import traceback
        traceback.print_exc()
        return JSONResponse({'error': str(e)}, status_code=500)


@app.get('/get_student/{student_name}')
def get_student_data(student_name: str):
    """Get data for a specific student"""
    db = get_db()
    student = db.get_student(student_name)
    if not student:
        return JSONResponse({'error': 'Student not found'}, status_code=404)
    return JSONResponse(student)


@app.get('/list_students')
def list_all_students():
    """Get all students with their statistics"""
    db = get_db()
    students = db.list_all_students()
    return JSONResponse({'students': students})


@app.put('/update_student/{student_id}')
def update_student_endpoint(student_id: str, payload: dict):
    """Update student information"""
    try:
        db = get_db()
        
        # Only allow updating name field
        update_data = {}
        if 'name' in payload:
            update_data['name'] = payload['name']
        
        if not update_data:
            return JSONResponse({'error': 'No valid fields to update'}, status_code=400)
        
        success = db.update_student(student_id, update_data)
        
        if success:
            return JSONResponse({'message': 'Student updated successfully'})
        else:
            return JSONResponse({'error': 'Student not found or not updated'}, status_code=404)
    except Exception as e:
        logger.error(f"Error updating student: {e}")
        import traceback
        traceback.print_exc()
        return JSONResponse({'error': str(e)}, status_code=500)


@app.delete('/delete_student/{student_id}')
def delete_student_endpoint(student_id: str):
    """Delete a student by ID"""
    try:
        db = get_db()
        success = db.delete_student(student_id)
        
        if success:
            return JSONResponse({'message': 'Student deleted successfully'})
        else:
            return JSONResponse({'error': 'Student not found'}, status_code=404)
    except Exception as e:
        logger.error(f"Error deleting student: {e}")
        import traceback
        traceback.print_exc()
        return JSONResponse({'error': str(e)}, status_code=500)


@app.get('/admin/qbank/{qbank_id}')
def admin_get_qbank(qbank_id: str):
    db = get_db()
    q = db.get_qbank(qbank_id)
    if not q:
        raise HTTPException(status_code=404, detail='Question bank not found')
    return JSONResponse({'qbank': q})


@app.patch('/admin/qbank/{qbank_id}')
def admin_patch_qbank(qbank_id: str, qbank: dict = None):
    # simple replace/override of qbank content (admin only)
    if qbank is None:
        raise HTTPException(status_code=400, detail='No qbank payload provided')
    db = get_db()
    from Database.db import QBANKS_COLLECTION
    coll = db.db[QBANKS_COLLECTION]
    from bson.objectid import ObjectId
    res = coll.update_one({'_id': ObjectId(qbank_id)}, {'$set': {'qbank': qbank}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail='Question bank not found')
    return JSONResponse({'status': 'ok'})



@app.post('/start_session')
def start_session(qbank_id: str = Form(...), teacher: str = Form(None)):
    db = get_db()
    q = db.get_qbank(qbank_id)
    if not q:
        raise HTTPException(status_code=404, detail='Question bank not found')
    sid = db.create_session(q['course'], qbank_id, teacher=teacher)
    return JSONResponse({'session_id': sid})


@app.get('/next_question')
def next_question(session_id: str, qtype: str = 'mcq'):
    db = get_db()
    # fetch session and qbank
    sess = db.get_session(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail='Session not found')
    qbank = db.get_qbank(sess['qbank_id'])
    if not qbank:
        raise HTTPException(status_code=404, detail='Question bank not found')
    # map qtype to keys
    key = 'multiple_choice' if qtype == 'mcq' else ('very_short' if qtype == 'short' else 'descriptive')
    qlist = qbank['qbank'].get(key) or []
    if not qlist:
        raise HTTPException(status_code=404, detail='No questions of requested type')

    asked = set(sess.get('asked', []))
    # filter unasked
    unasked = [q for q in qlist if q.get('id') not in asked]
    if not unasked:
        # all asked, reset behavior: allow asking again
        unasked = qlist

    q = random.choice(unasked)
    qid = q.get('id') or str(uuid.uuid4())
    # mark asked
    db.mark_question_asked(session_id, qid)
    # remove correct answer in response body for safety
    q_public = dict(q)
    q_public.pop('answer', None)
    q_public.pop('options', None) if key == 'multiple_choice' else None
    return JSONResponse({'question': q_public, 'question_id': qid, 'qtype': qtype})


@app.post('/submit_answer')
def submit_answer(session_id: str = Form(...), student_name: str = Form(...), question_id: str = Form(...), qtype: str = Form(...), answer: str = Form(...)):
    db = get_db()
    # find the question in qbank
    sess = db.get_session(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail='Session not found')
    qbank = db.get_qbank(sess['qbank_id'])
    if not qbank:
        raise HTTPException(status_code=404, detail='Question bank not found')
    # determine key
    key = 'multiple_choice' if qtype == 'mcq' else ('very_short' if qtype == 'short' else 'descriptive')
    qlist = qbank['qbank'].get(key) or []
    target = None
    for q in qlist:
        if q.get('id') == question_id:
            target = q
            break
    if not target:
        # try match by question text if id absent
        for q in qlist:
            if q.get('question') == question_id:
                target = q
                break
    if not target:
        raise HTTPException(status_code=404, detail='Question not found in qbank')

    # grade
    if qtype == 'mcq':
        correct = target.get('answer') or ''
        result = grade_mcq(answer, correct)
    elif qtype == 'short':
        ref = target.get('answer') or ''
        result = grade_short_answer(answer, ref)
    else:
        ref = target.get('answer') or ''
        result = grade_descriptive(answer, ref)

    db.save_answer(session_id, student_name, question_id, {'qtype': qtype, 'answer': answer, 'result': result})
    return JSONResponse({'status': 'ok', 'result': result})



@app.get('/cv/detect')
def cv_detect(snapshot_name: str = 'snapshot.jpg'):
    # legacy: use camera index 0
    out_path = os.path.join(snap_dir, snapshot_name)
    from CV.detector import get_random_person_from_camera
    res = get_random_person_from_camera(save_snapshot=out_path)
    if not res:
        raise HTTPException(status_code=500, detail='No detection')
    # return URL relative to server
    url = f"/snapshots/{os.path.basename(res.get('snapshot_path'))}"
    return JSONResponse({'snapshot': url, 'box': res.get('box')})


@app.post('/cv/detect_from_source')
def cv_detect_from_source(source: str = Form(None), duration_seconds: int = Form(None), retry_attempts: int = Form(0), retry_seconds: int = Form(2), inline_base64: bool = Form(False), file: UploadFile = File(None)):
    # source can be file path, RTSP, or camera index
    name = f"snap_{uuid.uuid4().hex[:8]}.jpg"
    out_path = os.path.join(snap_dir, name)
    
    # Use config value if not provided
    if duration_seconds is None:
        duration_seconds = DEFAULT_PROCESS_SEC
    
    # enforce configured maximum process seconds
    max_allowed = DEFAULT_PROCESS_SEC
    if duration_seconds > max_allowed:
        duration_seconds = max_allowed

    try:
        # if an uploaded file was provided, save it and use path
        temp_source = source
        temp_path = None
        if file is not None:
            os.makedirs('uploads', exist_ok=True)
            temp_path = os.path.join('uploads', file.filename)
            # write bytes in chunks to avoid memory issues
            with open(temp_path, 'wb') as f:
                chunk_size = 1024 * 1024  # 1MB chunks
                while chunk := file.file.read(chunk_size):
                    f.write(chunk)
            temp_source = temp_path
            # Close the file explicitly
            file.file.close()

        from CV.detector import select_random_person_from_video
        res = select_random_person_from_video(temp_source, out_path=out_path, duration_seconds=duration_seconds, max_frames=300, retry_attempts=retry_attempts, retry_seconds=retry_seconds)
        
        # Clean up temp file if it was created
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except:
                pass  # Ignore cleanup errors
                
    except Exception as e:
        # log full traceback for debugging
        logger.exception('Error during CV detection')
        # Clean up temp file on error
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except:
                pass
        # return the exception message to the client for local debugging
        raise HTTPException(status_code=500, detail=str(e))
    
    if not res:
        raise HTTPException(status_code=500, detail='No detection')
    
    url = f"/snapshots/{os.path.basename(res.get('snapshot_path'))}"
    
    if inline_base64:
        # read file and return base64
        try:
            with open(res.get('snapshot_path'), 'rb') as f:
                data = f.read()
            b64 = base64.b64encode(data).decode('utf-8')
            return JSONResponse({'snapshot_url': url, 'box': res.get('box'), 'inline_base64': b64})
        except Exception as e:
            logger.error(f"Error reading snapshot for base64: {e}")
            # Return without base64 if there's an error
            return JSONResponse({'snapshot_url': url, 'box': res.get('box')})
    
    return JSONResponse({'snapshot_url': url, 'box': res.get('box')})


if __name__ == '__main__':
    from config.config import AppConfig
    
    port = AppConfig.backend_port()
    host = AppConfig.backend_host()
    concurrency = AppConfig.limit_concurrency()
    keep_alive = AppConfig.timeout_keep_alive()
    
    # Reduce connections to avoid socket buffer exhaustion
    uvicorn.run(
        'Backend.main:app', 
        host=host, 
        port=port, 
        reload=True,
        limit_concurrency=concurrency,  # Limit concurrent connections
        timeout_keep_alive=keep_alive   # Close idle connections faster
    )
