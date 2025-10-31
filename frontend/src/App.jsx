import React, { useState, useRef } from 'react'
import './App.css'

function App() {
  const [activeTab, setActiveTab] = useState('cv') // 'cv', 'llm', 'qbank', or 'students'
  const [viewingQbankId, setViewingQbankId] = useState(null)
  
  // LLM Tab state - lifted to App level for persistence
  const [llmCourse, setLlmCourse] = useState('')
  const [llmFiles, setLlmFiles] = useState([])
  const [llmLog, setLlmLog] = useState('')
  const [llmQbankId, setLlmQbankId] = useState('')

  // CV Tab state - lifted to App level for persistence
  const [cvSourceText, setCvSourceText] = useState('')
  const [cvLog, setCvLog] = useState('')
  const [cvImageSrc, setCvImageSrc] = useState('')
  const [cvStudentName, setCvStudentName] = useState('')
  const [cvShowChatbot, setCvShowChatbot] = useState(false)

  return (
    <div className="app-root" style={{padding:20}}>
      <h1>Classroom Tutor AI</h1>
      <div style={{marginBottom:20, borderBottom:'2px solid #ddd'}}>
        <button 
          onClick={()=>{setActiveTab('cv'); setViewingQbankId(null)}} 
          style={{
            padding:'10px 20px', 
            marginRight:8, 
            fontWeight: activeTab==='cv'?'bold':'normal',
            borderBottom: activeTab==='cv'?'3px solid #007bff':'none',
            background:'transparent',
            border:'none',
            cursor:'pointer'
          }}
        >
          CV Detection
        </button>
        <button 
          onClick={()=>{setActiveTab('llm'); setViewingQbankId(null)}} 
          style={{
            padding:'10px 20px',
            fontWeight: activeTab==='llm'?'bold':'normal',
            borderBottom: activeTab==='llm'?'3px solid #007bff':'none',
            background:'transparent',
            border:'none',
            cursor:'pointer'
          }}
        >
          LLM Question Bank
        </button>
        <button 
          onClick={()=>{setActiveTab('students'); setViewingQbankId(null)}} 
          style={{
            padding:'10px 20px',
            marginRight:8,
            fontWeight: activeTab==='students'?'bold':'normal',
            borderBottom: activeTab==='students'?'3px solid #007bff':'none',
            background:'transparent',
            border:'none',
            cursor:'pointer'
          }}
        >
          📊 Student Details
        </button>
        {viewingQbankId && (
          <button 
            onClick={()=>setActiveTab('qbank')} 
            style={{
              padding:'10px 20px',
              fontWeight: activeTab==='qbank'?'bold':'normal',
              borderBottom: activeTab==='qbank'?'3px solid #007bff':'none',
              background:'transparent',
              border:'none',
              cursor:'pointer'
            }}
          >
            📋 View Question Bank
          </button>
        )}
      </div>

      {activeTab === 'cv' && (
        <CVTab 
          sourceText={cvSourceText}
          setSourceText={setCvSourceText}
          log={cvLog}
          setLog={setCvLog}
          imageSrc={cvImageSrc}
          setImageSrc={setCvImageSrc}
          studentName={cvStudentName}
          setStudentName={setCvStudentName}
          showChatbot={cvShowChatbot}
          setShowChatbot={setCvShowChatbot}
        />
      )}
      {activeTab === 'llm' && (
        <LLMTab 
          onViewQbank={(id)=>{setViewingQbankId(id); setActiveTab('qbank')}}
          course={llmCourse}
          setCourse={setLlmCourse}
          files={llmFiles}
          setFiles={setLlmFiles}
          log={llmLog}
          setLog={setLlmLog}
          qbankId={llmQbankId}
          setQbankId={setLlmQbankId}
        />
      )}
      {activeTab === 'qbank' && viewingQbankId && <QuestionBankViewer qbankId={viewingQbankId} onBack={()=>setActiveTab('llm')} />}
      {activeTab === 'students' && <StudentDetailsTab />}
    </div>
  )
}

function QuestionChatbot({studentName, onEndSession}) {
  const [questionBanks, setQuestionBanks] = useState([])
  const [selectedQbankId, setSelectedQbankId] = useState(null)
  const [qbankData, setQbankData] = useState(null)
  const [selectedType, setSelectedType] = useState(null) // 'multiple_choice', 'very_short', 'descriptive'
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [userAnswer, setUserAnswer] = useState('')
  const [showResult, setShowResult] = useState(false)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [sessionAnswers, setSessionAnswers] = useState([]) // Store answers during session

  // Helper function to add answer to session (not saved to DB yet)
  function addAnswerToSession(question, studentAnswer, correctAnswer, isCorrect, score = 0, questionType) {
    const answerData = {
      question: question,
      student_answer: studentAnswer,
      correct_answer: correctAnswer,
      is_correct: isCorrect,
      score: score,
      question_type: questionType,
      timestamp: new Date().toISOString()
    }
    setSessionAnswers(prev => [...prev, answerData])
    console.log('Answer added to session. Total answers:', sessionAnswers.length + 1)
  }

  // Save all session answers to MongoDB when user clicks "End Session"
  async function saveSessionToDatabase() {
    if (sessionAnswers.length === 0) {
      alert('No answers to save! Please answer at least one question.')
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/save_session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          student_name: studentName,
          answers: sessionAnswers
        })
      })

      if (!response.ok) {
        throw new Error('Failed to save session')
      }

      const data = await response.json()
      console.log('Session saved:', data)
      
      alert(`✅ Session saved successfully!\n\nStudent: ${studentName}\nQuestions answered: ${sessionAnswers.length}\nData saved to database.`)
      
      // Clear session and go back
      setSessionAnswers([])
      if (onEndSession) onEndSession()
    } catch (error) {
      console.error('Error saving session:', error)
      alert('❌ Error saving session. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Load available question banks
  React.useEffect(() => {
    console.log('QuestionChatbot: Component mounted, loading question banks...')
    console.log('QuestionChatbot: Fetching from /list_question_banks')
    
    fetch('/list_question_banks')
      .then(r => {
        console.log('QuestionChatbot: Response status:', r.status)
        if (!r.ok) {
          throw new Error(`HTTP error! status: ${r.status}`)
        }
        return r.json()
      })
      .then(data => {
        console.log('QuestionChatbot: Received data:', data)
        if (data.qbanks) {
          console.log('QuestionChatbot: Found', data.qbanks.length, 'question banks')
          setQuestionBanks(data.qbanks)
        } else {
          console.log('QuestionChatbot: No qbanks field in response')
          setQuestionBanks([])
        }
      })
      .catch(err => {
        console.error('QuestionChatbot: Error loading question banks:', err)
        console.error('QuestionChatbot: Error details:', err.message)
        setQuestionBanks([])
      })
  }, [])

  // Load selected question bank
  async function loadQuestionBank(qbankId) {
    setLoading(true)
    try {
      console.log('QuestionChatbot: Loading question bank:', qbankId)
      const resp = await fetch(`/get_question_bank/${qbankId}`)
      const data = await resp.json()
      console.log('QuestionChatbot: Received question bank data:', data)
      setQbankData(data)
      setSelectedQbankId(qbankId)
    } catch(err) {
      console.error('Error loading question bank:', err)
    } finally {
      setLoading(false)
    }
  }

  function selectQuestionType(type) {
    setSelectedType(type)
    setCurrentQuestionIndex(0)
    setUserAnswer('')
    setShowResult(false)
    setResult(null)
  }

  function getCurrentQuestion() {
    if (!qbankData || !selectedType) return null
    const questions = qbankData[selectedType] || []
    return questions[currentQuestionIndex]
  }

  function handleMCQAnswer(option) {
    const question = getCurrentQuestion()
    
    // Find the index of the selected option
    const selectedIndex = question.options.indexOf(option)
    const selectedLetter = String.fromCharCode(65 + selectedIndex) // Convert 0->A, 1->B, etc.
    
    // Check if correct
    const isCorrect = selectedLetter === question.answer
    
    // Get the correct answer's full text
    const correctIndex = question.answer.charCodeAt(0) - 65 // Convert A->0, B->1, etc.
    const correctAnswerText = question.options[correctIndex]
    
    setResult({
      isCorrect,
      correctAnswer: `${question.answer}. ${correctAnswerText}`,
      userAnswer: `${selectedLetter}. ${option}`,
      explanation: question.explanation || 'No explanation available'
    })
    setShowResult(true)
    
    // Add answer to session (not saved to DB yet) - store both letter and text
    addAnswerToSession(
      question.question, 
      `${selectedLetter}. ${option}`, 
      `${question.answer}. ${correctAnswerText}`, 
      isCorrect, 
      0, 
      'mcq'
    )
  }

  function handleShortAnswer() {
    const question = getCurrentQuestion()
    const correctAnswer = question.answer.toLowerCase()
    const userAns = userAnswer.toLowerCase()
    
    // Simple keyword matching
    const correctKeywords = correctAnswer.split(/\s+/)
    const userKeywords = userAns.split(/\s+/)
    const matchedKeywords = correctKeywords.filter(kw => userKeywords.includes(kw))
    const matchPercent = (matchedKeywords.length / correctKeywords.length) * 100
    const isCorrect = matchPercent >= 50
    
    setResult({
      isCorrect: isCorrect,
      correctAnswer: question.answer,
      userAnswer: userAnswer,
      matchPercent: matchPercent.toFixed(1),
      explanation: question.explanation || 'No explanation available'
    })
    setShowResult(true)
    
    // Add answer to session (not saved to DB yet)
    addAnswerToSession(question.question, userAnswer, question.answer, isCorrect, matchPercent, 'short')
  }

  async function handleDescriptiveAnswer() {
    const question = getCurrentQuestion()
    setLoading(true)
    
    try {
      // Send to backend for context similarity scoring
      const resp = await fetch('/score_answer', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          user_answer: userAnswer,
          correct_answer: question.answer,
          question: question.question
        })
      })
      
      const data = await resp.json()
      const isCorrect = data.score >= 50
      setResult({
        isCorrect: isCorrect,
        correctAnswer: question.answer,
        userAnswer: userAnswer,
        score: data.score,
        explanation: question.explanation || 'No explanation available'
      })
      setShowResult(true)
      
      // Add answer to session (not saved to DB yet)
      addAnswerToSession(question.question, userAnswer, question.answer, isCorrect, data.score, 'descriptive')
    } catch(err) {
      console.error('Error scoring answer:', err)
      setResult({
        isCorrect: false,
        correctAnswer: question.answer,
        userAnswer: userAnswer,
        score: 0,
        explanation: 'Error scoring answer'
      })
      setShowResult(true)
    } finally {
      setLoading(false)
    }
  }

  function nextQuestion() {
    const questions = qbankData[selectedType] || []
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1)
      setUserAnswer('')
      setShowResult(false)
      setResult(null)
    }
  }

  const currentQuestion = getCurrentQuestion()

  return (
    <div style={{marginTop:20, padding:20, background:'#f9f9f9', borderRadius:8, border:'2px solid #007bff'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:15}}>
        <h3 style={{color:'#007bff', margin:0}}>💬 Question Session for {studentName}</h3>
        {sessionAnswers.length > 0 && (
          <button 
            onClick={saveSessionToDatabase}
            disabled={loading}
            style={{
              padding:'10px 20px',
              background:'#28a745',
              color:'white',
              border:'none',
              borderRadius:6,
              fontWeight:'bold',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize:14,
              opacity: loading ? 0.6 : 1
            }}
          >
            {loading ? '⏳ Saving...' : `🛑 End Session (${sessionAnswers.length} answers)`}
          </button>
        )}
      </div>
      
      {loading && <p style={{color:'#007bff', fontWeight:600}}>⏳ Loading...</p>}
      
      {!selectedQbankId && !loading && (
        <div>
          <p style={{fontWeight:600, marginBottom:10}}>Select a Question Bank:</p>
          {questionBanks.length === 0 ? (
            <div>
              <p style={{color:'#dc3545', fontWeight:600}}>⚠️ No question banks available.</p>
              <p style={{color:'#666', marginTop:8}}>Please generate one in the LLM tab first:</p>
              <ol style={{color:'#666', marginLeft:20, marginTop:8}}>
                <li>Go to "LLM Question Bank" tab</li>
                <li>Enter a course name</li>
                <li>Upload PDF/PPT/TXT files</li>
                <li>Click "Generate Question Bank"</li>
                <li>Come back here and the question bank will appear!</li>
              </ol>
            </div>
          ) : (
            <div style={{display:'flex', flexDirection:'column', gap:10}}>
              {questionBanks.map(qb => (
                <button 
                  key={qb._id} 
                  onClick={() => loadQuestionBank(qb._id)}
                  style={{padding:12, background:'white', border:'2px solid #007bff', borderRadius:6, cursor:'pointer', textAlign:'left'}}
                >
                  <strong>{qb.course}</strong> - {new Date(qb.created_at).toLocaleString()}
                  <div style={{fontSize:12, color:'#666', marginTop:4}}>
                    {qb.qbank?.multiple_choice?.length || 0} MCQ, {qb.qbank?.very_short?.length || 0} Short, {qb.qbank?.descriptive?.length || 0} Descriptive
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedQbankId && !selectedType && (
        <div>
          <p style={{fontWeight:600, marginBottom:15}}>Select Question Type:</p>
          <div style={{display:'flex', gap:15}}>
            <button 
              onClick={() => selectQuestionType('multiple_choice')}
              style={{padding:'15px 25px', background:'#4a90e2', color:'white', border:'none', borderRadius:6, cursor:'pointer', fontSize:16, fontWeight:600}}
            >
              📝 Multiple Choice ({qbankData?.multiple_choice?.length || 0})
            </button>
            <button 
              onClick={() => selectQuestionType('very_short')}
              style={{padding:'15px 25px', background:'#50c878', color:'white', border:'none', borderRadius:6, cursor:'pointer', fontSize:16, fontWeight:600}}
            >
              ✏️ Very Short Answer ({qbankData?.very_short?.length || 0})
            </button>
            <button 
              onClick={() => selectQuestionType('descriptive')}
              style={{padding:'15px 25px', background:'#9370db', color:'white', border:'none', borderRadius:6, cursor:'pointer', fontSize:16, fontWeight:600}}
            >
              📖 Descriptive ({qbankData?.descriptive?.length || 0})
            </button>
          </div>
          <button 
            onClick={() => {setSelectedQbankId(null); setQbankData(null)}}
            style={{marginTop:15, padding:'8px 16px', background:'#dc3545', color:'white', border:'none', borderRadius:4, cursor:'pointer'}}
          >
            ← Back to Question Banks
          </button>
        </div>
      )}

      {selectedType && currentQuestion && (
        <div>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:15}}>
            <h4 style={{margin:0}}>
              {selectedType === 'multiple_choice' && '📝 Multiple Choice'}
              {selectedType === 'very_short' && '✏️ Very Short Answer'}
              {selectedType === 'descriptive' && '📖 Descriptive'}
              {' - Question '}{currentQuestionIndex + 1}/{qbankData[selectedType].length}
            </h4>
            <button 
              onClick={() => {setSelectedType(null); setShowResult(false); setResult(null)}}
              style={{padding:'6px 12px', background:'#6c757d', color:'white', border:'none', borderRadius:4, cursor:'pointer'}}
            >
              ← Back to Types
            </button>
          </div>

          <div style={{background:'white', padding:20, borderRadius:8, marginBottom:15}}>
            <p style={{fontSize:18, fontWeight:600, marginBottom:15}}>{currentQuestion.question}</p>

            {selectedType === 'multiple_choice' && !showResult && (
              <div style={{display:'flex', flexDirection:'column', gap:10}}>
                {currentQuestion.options.map((opt, idx) => (
                  <button 
                    key={idx}
                    onClick={() => handleMCQAnswer(opt)}
                    style={{padding:12, background:'#e7f3ff', border:'2px solid #007bff', borderRadius:6, cursor:'pointer', textAlign:'left', fontSize:16}}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {selectedType === 'very_short' && !showResult && (
              <div>
                <input 
                  type="text"
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type your answer..."
                  style={{width:'100%', padding:12, fontSize:16, marginBottom:10, borderRadius:4, border:'2px solid #ddd'}}
                />
                <button 
                  onClick={handleShortAnswer}
                  disabled={!userAnswer.trim()}
                  style={{padding:'10px 20px', background:'#28a745', color:'white', border:'none', borderRadius:4, cursor:'pointer', fontSize:16}}
                >
                  Submit Answer
                </button>
              </div>
            )}

            {selectedType === 'descriptive' && !showResult && (
              <div>
                <textarea 
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type your detailed answer..."
                  rows={6}
                  style={{width:'100%', padding:12, fontSize:16, marginBottom:10, borderRadius:4, border:'2px solid #ddd'}}
                />
                <button 
                  onClick={handleDescriptiveAnswer}
                  disabled={!userAnswer.trim() || loading}
                  style={{padding:'10px 20px', background:'#28a745', color:'white', border:'none', borderRadius:4, cursor:'pointer', fontSize:16}}
                >
                  {loading ? 'Scoring...' : 'Submit Answer'}
                </button>
              </div>
            )}

            {showResult && result && (
              <div style={{marginTop:20, padding:15, background: result.isCorrect ? '#d4edda' : '#f8d7da', borderRadius:6}}>
                <h4 style={{color: result.isCorrect ? '#155724' : '#721c24', marginTop:0}}>
                  {result.isCorrect ? '✅ Correct!' : '❌ Incorrect'}
                  {result.score !== undefined && ` (Score: ${result.score}%)`}
                  {result.matchPercent !== undefined && ` (Match: ${result.matchPercent}%)`}
                </h4>
                
                <div style={{marginTop:10}}>
                  <p><strong>Your Answer:</strong> {result.userAnswer}</p>
                  <p><strong>Correct Answer:</strong> {result.correctAnswer}</p>
                  {result.explanation && <p><strong>Explanation:</strong> {result.explanation}</p>}
                </div>

                {currentQuestionIndex < qbankData[selectedType].length - 1 && (
                  <button 
                    onClick={nextQuestion}
                    style={{marginTop:15, padding:'10px 20px', background:'#007bff', color:'white', border:'none', borderRadius:4, cursor:'pointer'}}
                  >
                    Next Question →
                  </button>
                )}
                {currentQuestionIndex === qbankData[selectedType].length - 1 && (
                  <p style={{marginTop:15, fontWeight:600, color:'#007bff'}}>🎉 You've completed all questions in this category!</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CVTab({sourceText, setSourceText, log, setLog, imageSrc, setImageSrc, studentName, setStudentName, showChatbot, setShowChatbot}) {
  const [loading, setLoading] = useState(false)
  const fileRef = useRef()

  function appendLog(s){ setLog(l => (l ? l + '\n' : '') + s) }

  function handleNameSubmit() {
    if (studentName.trim()) {
      setShowChatbot(true)
    }
  }

  async function handleSubmit(e){
    e.preventDefault()
    setImageSrc('')
    setLog('')
    setShowChatbot(false) // Reset chatbot when uploading new video
    setStudentName('') // Reset student name

    const f = fileRef.current && fileRef.current.files && fileRef.current.files[0]
    if(!f && !sourceText){
      appendLog('Please choose a file or enter a source (camera index / rtsp / filepath).')
      return
    }

    const form = new FormData()
    if(f){
      form.append('file', f, f.name)
      form.append('source', 'uploaded')
    } else {
      form.append('source', sourceText)
    }
    form.append('duration_seconds', '5')
    form.append('inline_base64', 'true')

    setLoading(true)
    appendLog('Uploading...')

    try{
      const resp = await fetch('/cv/detect_from_source', {
        method: 'POST',
        body: form
      })

      if(!resp.ok){
        const txt = await resp.text()
        appendLog(`Server error ${resp.status}: ${txt}`)
        setLoading(false)
        return
      }

      const data = await resp.json()
      appendLog('Received response from server.')

      if(data.inline_base64){
        setImageSrc('data:image/jpeg;base64,' + data.inline_base64)
        appendLog('Displayed inline image.')
      } else if(data.snapshot_url){
        setImageSrc(data.snapshot_url)
        appendLog('Displayed snapshot_url: ' + data.snapshot_url)
      } else if(data.snapshot){
        setImageSrc('data:image/jpeg;base64,' + data.snapshot)
        appendLog('Displayed fallback snapshot field.')
      } else {
        appendLog('No image returned. Full response: ' + JSON.stringify(data))
      }

    }catch(err){
      appendLog('Network error: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h2>Upload a video (or use camera) — CV Detect</h2>
      <form onSubmit={handleSubmit} style={{maxWidth:760}}>
        <div style={{marginBottom:8}}>
          <label style={{display:'block',fontWeight:600}}>Video file</label>
          <input ref={fileRef} type="file" accept="video/*" />
        </div>

        <div style={{marginBottom:8}}>
          <label style={{display:'block',fontWeight:600}}>Or camera / source string</label>
          <input
            type="text"
            placeholder="0 or rtsp://... or path/to/file.mp4"
            value={sourceText}
            onChange={e=>setSourceText(e.target.value)}
            style={{width:'100%'}}
          />
        </div>

        <div style={{marginTop:12}}>
          <button type="submit" disabled={loading} style={{padding:'8px 14px'}}>{loading? 'Working...' : 'Upload & Detect'}</button>
        </div>
      </form>

      <div style={{marginTop:18}}>
        <h3>Result</h3>
        {imageSrc ? (
          <div>
            <img src={imageSrc} alt="snapshot" style={{maxWidth:'100%',border:'1px solid #ddd'}}/>
            
            {!showChatbot && (
              <div style={{marginTop:15, padding:15, background:'#f0f8ff', borderRadius:8}}>
                <label style={{display:'block', fontWeight:600, marginBottom:8}}>Enter Student Name:</label>
                <input 
                  type="text" 
                  value={studentName} 
                  onChange={(e)=>setStudentName(e.target.value)}
                  placeholder="Student name"
                  style={{padding:8, width:'300px', marginRight:10}}
                />
                <button onClick={handleNameSubmit} style={{padding:'8px 16px', background:'#28a745', color:'white', border:'none', borderRadius:4, cursor:'pointer'}}>
                  Start Questioning
                </button>
              </div>
            )}

            {showChatbot && (
              <QuestionChatbot 
                studentName={studentName} 
                onEndSession={() => {
                  setShowChatbot(false)
                  setStudentName('')
                  appendLog('Session ended. Student data saved to database.')
                }}
              />
            )}
          </div>
        ) : (
          <div style={{color:'#666'}}>No image yet</div>
        )}
      </div>

      <div style={{marginTop:18}}>
        <h3>Log</h3>
        <pre style={{background:'#f7f7f7',padding:12,whiteSpace:'pre-wrap'}}>{log || 'No activity'}</pre>
      </div>
    </div>
  )
}

function LLMTab({onViewQbank, course, setCourse, files, setFiles, log, setLog, qbankId, setQbankId}) {
  const [loading, setLoading] = useState(false)
  const [availableQbanks, setAvailableQbanks] = useState([])
  const [showAvailable, setShowAvailable] = useState(false)
  const [editingQbank, setEditingQbank] = useState(null)
  const [editCourseName, setEditCourseName] = useState('')
  const fileInputRef = useRef()

  // Load available question banks
  React.useEffect(() => {
    loadAvailableQbanks()
  }, [])

  async function loadAvailableQbanks() {
    try {
      const resp = await fetch('/list_question_banks')
      const data = await resp.json()
      setAvailableQbanks(data.qbanks || [])
    } catch (err) {
      console.error('Error loading question banks:', err)
    }
  }

  async function handleEditQbank(qbank, event) {
    event.stopPropagation()
    setEditingQbank(qbank)
    setEditCourseName(qbank.course || '')
  }

  async function saveQbankEdit() {
    if (!editCourseName.trim()) {
      alert('Course name cannot be empty')
      return
    }

    try {
      const resp = await fetch(`/update_question_bank/${editingQbank._id}`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ course: editCourseName.trim() })
      })

      if (resp.ok) {
        alert('✅ Question bank updated successfully!')
        setEditingQbank(null)
        setEditCourseName('')
        await loadAvailableQbanks()
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to update question bank'}`)
      }
    } catch (err) {
      console.error('Error updating question bank:', err)
      alert('❌ Error updating question bank')
    }
  }

  async function handleDeleteQbank(qbank, event) {
    event.stopPropagation()

    if (!confirm(`⚠️ Are you sure you want to delete this question bank?\n\nCourse: ${qbank.course}\nID: ${qbank._id}\n\nThis action cannot be undone!`)) {
      return
    }

    try {
      const resp = await fetch(`/delete_question_bank/${qbank._id}`, {
        method: 'DELETE'
      })

      if (resp.ok) {
        alert('✅ Question bank deleted successfully!')
        await loadAvailableQbanks()
        // If viewing this question bank, clear the view
        if (qbankId === qbank._id) {
          setQbankId(null)
        }
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to delete question bank'}`)
      }
    } catch (err) {
      console.error('Error deleting question bank:', err)
      alert('❌ Error deleting question bank')
    }
  }

  function appendLog(s){ setLog(l => (l ? l + '\n' : '') + s) }

  function handleFileChange(e){
    const selectedFiles = Array.from(e.target.files || [])
    setFiles(selectedFiles)
    appendLog(`Selected ${selectedFiles.length} file(s): ${selectedFiles.map(f=>f.name).join(', ')}`)
  }

  async function handleGenerateQBank(e){
    e.preventDefault()
    setLog('')
    setQbankId('')

    if(!course.trim()){
      appendLog('Please enter a course name.')
      return
    }
    if(files.length === 0){
      appendLog('Please select at least one PDF or PPT file.')
      return
    }

    setLoading(true)
    appendLog(`📤 Uploading ${files.length} file(s) and generating question bank...`)
    appendLog('⏱️  This may take 30-90 seconds per file depending on size...')

    // for prototype: upload one file at a time and generate qbank for each
    // in production, you might merge or batch them
    try {
      for(let i=0; i<files.length; i++){
        const f = files[i]
        appendLog(`\n📄 Processing file ${i+1}/${files.length}: ${f.name}`)
        appendLog(`   File size: ${(f.size / 1024).toFixed(2)} KB`)
        
        const form = new FormData()
        form.append('course', course)
        form.append('file', f, f.name)

        appendLog('   🔄 Uploading to backend...')
        
        const resp = await fetch('/upload_notes', {
          method: 'POST',
          body: form
        })

        if(!resp.ok){
          const txt = await resp.text()
          appendLog(`   ❌ Error: ${resp.status} - ${txt}`)
          appendLog(`   Server response: ${txt}`)
          continue
        }

        const data = await resp.json()
        appendLog(`   ✅ Success! Question bank ID: ${data.question_bank_id}`)
        if(data.stats){
          appendLog(`   📊 Generated: ${data.stats.multiple_choice} MCQ, ${data.stats.very_short} short, ${data.stats.descriptive} descriptive`)
        }
        setQbankId(data.question_bank_id) // show last one generated
      }
      appendLog('\n🎉 All files processed successfully!')
      // Refresh the available question banks list
      loadAvailableQbanks()
    } catch(err){
      appendLog(`\n❌ Network error: ${err.message}`)
      appendLog('   Make sure backend is running on http://localhost:8009')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h2>LLM Question Bank Generation</h2>
      
      {/* Available Question Banks Section */}
      <div style={{marginBottom:20, padding:15, background:'#f0f8ff', border:'1px solid #007bff', borderRadius:6}}>
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
          <h3 style={{margin:0, color:'#007bff'}}>📚 Available Question Banks ({availableQbanks.length})</h3>
          <button 
            onClick={() => setShowAvailable(!showAvailable)}
            style={{
              padding:'6px 12px',
              background:'#007bff',
              color:'white',
              border:'none',
              borderRadius:4,
              cursor:'pointer',
              fontSize:14
            }}
          >
            {showAvailable ? '▼ Hide List' : '▶ Show List'}
          </button>
        </div>
        
        {showAvailable && (
          <div style={{marginTop:15}}>
            {availableQbanks.length === 0 ? (
              <p style={{color:'#666', fontStyle:'italic'}}>No question banks available yet. Generate one below!</p>
            ) : (
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:12}}>
                {availableQbanks.map((qb, idx) => (
                  <div 
                    key={qb._id}
                    style={{
                      padding:12,
                      background:'white',
                      border:'2px solid #007bff',
                      borderRadius:6,
                      cursor:'pointer',
                      transition:'all 0.2s'
                    }}
                    onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-2px)'}
                    onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                  >
                    <div style={{fontWeight:'bold', color:'#007bff', marginBottom:6}}>
                      📋 Question Bank #{idx + 1}
                    </div>
                    <div style={{fontSize:14, color:'#666', marginBottom:8}}>
                      <strong>Course:</strong> {qb.course || 'N/A'}
                    </div>
                    <div style={{fontSize:12, color:'#999', marginBottom:10}}>
                      ID: {qb._id.substring(0, 8)}...
                    </div>
                    <div style={{display:'flex', gap:6}}>
                      <button
                        onClick={() => onViewQbank(qb._id)}
                        style={{
                          flex:1,
                          padding:'8px',
                          background:'#28a745',
                          color:'white',
                          border:'none',
                          borderRadius:4,
                          cursor:'pointer',
                          fontWeight:'bold',
                          fontSize:13
                        }}
                      >
                        👁️ View
                      </button>
                      <button
                        onClick={(e) => handleEditQbank(qb, e)}
                        style={{
                          padding:'8px 10px',
                          background:'#ffc107',
                          color:'#000',
                          border:'none',
                          borderRadius:4,
                          cursor:'pointer',
                          fontSize:13
                        }}
                        title="Edit question bank"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={(e) => handleDeleteQbank(qb, e)}
                        style={{
                          padding:'8px 10px',
                          background:'#dc3545',
                          color:'white',
                          border:'none',
                          borderRadius:4,
                          cursor:'pointer',
                          fontSize:13
                        }}
                        title="Delete question bank"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div style={{marginTop:12, textAlign:'center'}}>
              <button
                onClick={loadAvailableQbanks}
                style={{
                  padding:'6px 12px',
                  background:'#6c757d',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer',
                  fontSize:13
                }}
              >
                🔄 Refresh List
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Question Bank Generation Form */}
      <h3 style={{marginTop:20}}>Generate New Question Bank</h3>
      <form onSubmit={handleGenerateQBank} style={{maxWidth:760}}>
        <div style={{marginBottom:8}}>
          <label style={{display:'block',fontWeight:600}}>Course Name</label>
          <input
            type="text"
            placeholder="e.g. Introduction to Computer Science"
            value={course}
            onChange={e=>setCourse(e.target.value)}
            style={{width:'100%',padding:6}}
          />
        </div>

        <div style={{marginBottom:8}}>
          <label style={{display:'block',fontWeight:600}}>Upload PDF / PPT / TXT files</label>
          <input 
            ref={fileInputRef}
            type="file" 
            accept=".pdf,.ppt,.pptx,.txt" 
            multiple 
            onChange={handleFileChange}
          />
          <div style={{marginTop:4,fontSize:14,color:'#666'}}>
            {files.length > 0 && `${files.length} file(s) selected`}
          </div>
        </div>

        <div style={{marginTop:12}}>
          <button type="submit" disabled={loading} style={{padding:'8px 14px'}}>
            {loading ? 'Generating...' : 'Generate Question Bank'}
          </button>
        </div>
      </form>

      {qbankId && (
        <div style={{marginTop:18,padding:12,background:'#e7f7e7',border:'1px solid #5c5'}}>
          <strong>✅ Question Bank Created!</strong>
          <div style={{marginTop:8}}>ID: <code>{qbankId}</code></div>
          <div style={{marginTop:12}}>
            <button 
              onClick={()=>onViewQbank(qbankId)}
              style={{
                padding:'10px 20px',
                background:'#28a745',
                color:'white',
                border:'none',
                borderRadius:4,
                cursor:'pointer',
                fontWeight:'bold'
              }}
            >
              📋 View Question Bank
            </button>
          </div>
        </div>
      )}

      <div style={{marginTop:18}}>
        <h3>Log</h3>
        <pre style={{background:'#f7f7f7',padding:12,whiteSpace:'pre-wrap'}}>{log || 'No activity'}</pre>
      </div>

      {/* Edit Question Bank Modal */}
      {editingQbank && (
        <div style={{
          position:'fixed',
          top:0,
          left:0,
          right:0,
          bottom:0,
          backgroundColor:'rgba(0,0,0,0.5)',
          display:'flex',
          alignItems:'center',
          justifyContent:'center',
          zIndex:1000
        }}>
          <div style={{
            backgroundColor:'white',
            padding:30,
            borderRadius:8,
            maxWidth:500,
            width:'90%',
            boxShadow:'0 4px 20px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{marginTop:0}}>✏️ Edit Question Bank</h3>
            <div style={{marginBottom:20}}>
              <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                Course Name:
              </label>
              <input 
                type="text"
                value={editCourseName}
                onChange={(e) => setEditCourseName(e.target.value)}
                style={{
                  width:'100%',
                  padding:10,
                  fontSize:16,
                  border:'2px solid #ddd',
                  borderRadius:4,
                  boxSizing:'border-box'
                }}
                autoFocus
                onKeyPress={(e) => {
                  if (e.key === 'Enter') saveQbankEdit()
                }}
              />
              <div style={{fontSize:12,color:'#666',marginTop:8}}>
                Note: This only updates the course name. To edit individual questions, view the question bank.
              </div>
            </div>
            <div style={{display:'flex',gap:10,justifyContent:'flex-end'}}>
              <button 
                onClick={() => {
                  setEditingQbank(null)
                  setEditCourseName('')
                }}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#6c757d',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={saveQbankEdit}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#007bff',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function QuestionBankViewer({qbankId, onBack}) {
  const [qbank, setQbank] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingQuestion, setEditingQuestion] = useState(null)
  const [editQuestionData, setEditQuestionData] = useState({})

  useState(()=>{
    async function fetchQbank(){
      setLoading(true)
      setError('')
      try {
        const resp = await fetch(`/admin/qbank/${qbankId}`)
        if(!resp.ok){
          const txt = await resp.text()
          setError(`Error ${resp.status}: ${txt}`)
          setLoading(false)
          return
        }
        const data = await resp.json()
        setQbank(data.qbank)
        setLoading(false)
      } catch(err){
        setError('Network error: ' + err.message)
        setLoading(false)
      }
    }
    fetchQbank()
  },[qbankId])

  function handleEditQuestion(question, type, index) {
    setEditingQuestion({question, type, index})
    setEditQuestionData({...question})
  }

  async function saveQuestionEdit() {
    if (!editingQuestion) return

    try {
      // Update the question in the local qbank state
      const updatedQbank = {...qbank}
      const typeKey = editingQuestion.type === 'mcq' ? 'multiple_choice' : 
                      editingQuestion.type === 'short' ? 'very_short' : 'descriptive'
      
      updatedQbank.qbank[typeKey][editingQuestion.index] = editQuestionData

      // Send update to backend
      const resp = await fetch(`/update_question_bank/${qbankId}`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ qbank: updatedQbank.qbank })
      })

      if (resp.ok) {
        alert('✅ Question updated successfully!')
        setQbank(updatedQbank)
        setEditingQuestion(null)
        setEditQuestionData({})
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to update question'}`)
      }
    } catch (err) {
      console.error('Error updating question:', err)
      alert('❌ Error updating question')
    }
  }

  async function handleDeleteQuestion(type, index) {
    if (!confirm('⚠️ Are you sure you want to delete this question?\n\nThis action cannot be undone!')) {
      return
    }

    try {
      // Remove question from local qbank state
      const updatedQbank = {...qbank}
      const typeKey = type === 'mcq' ? 'multiple_choice' : 
                      type === 'short' ? 'very_short' : 'descriptive'
      
      updatedQbank.qbank[typeKey].splice(index, 1)

      // Send update to backend
      const resp = await fetch(`/update_question_bank/${qbankId}`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ qbank: updatedQbank.qbank })
      })

      if (resp.ok) {
        alert('✅ Question deleted successfully!')
        setQbank(updatedQbank)
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to delete question'}`)
      }
    } catch (err) {
      console.error('Error deleting question:', err)
      alert('❌ Error deleting question')
    }
  }

  if(loading) return <div style={{textAlign:'center',padding:40}}>⏳ Loading question bank...</div>
  if(error) return <div style={{color:'red',padding:20}}>❌ {error}</div>
  if(!qbank) return <div style={{padding:20}}>No question bank data found.</div>

  const mcqs = qbank.qbank?.multiple_choice || []
  const shorts = qbank.qbank?.very_short || []
  const descriptive = qbank.qbank?.descriptive || []

  return (
    <div style={{maxWidth:1000,margin:'0 auto'}}>
      <div style={{marginBottom:20,display:'flex',alignItems:'center',gap:12}}>
        <button onClick={onBack} style={{padding:'8px 16px',cursor:'pointer'}}>← Back</button>
        <div>
          <h2 style={{margin:0}}>Question Bank: {qbank.course}</h2>
          <div style={{fontSize:14,color:'#666',marginTop:4}}>
            ID: {qbank._id} • {mcqs.length} MCQ • {shorts.length} Short Answer • {descriptive.length} Descriptive
          </div>
        </div>
      </div>

      {/* Multiple Choice Questions */}
      {mcqs.length > 0 && (
        <section style={{marginBottom:30}}>
          <h3 style={{color:'#007bff',borderBottom:'2px solid #007bff',paddingBottom:8}}>
            📝 Multiple Choice Questions ({mcqs.length})
          </h3>
          {mcqs.map((q, idx)=>(
            <div key={q.id || idx} style={{
              background:'#f8f9fa',
              padding:16,
              marginBottom:12,
              borderRadius:8,
              border:'1px solid #dee2e6'
            }}>
              <div style={{fontWeight:'bold',marginBottom:12}}>
                Q{idx+1}. {q.question}
              </div>
              <div style={{marginLeft:20}}>
                {q.options && q.options.map((opt,i)=>(
                  <div key={i} style={{
                    padding:'6px 12px',
                    marginBottom:6,
                    background: q.answer === String.fromCharCode(65+i) ? '#d4edda' : 'white',
                    border:'1px solid #ccc',
                    borderRadius:4,
                    fontWeight: q.answer === String.fromCharCode(65+i) ? 'bold' : 'normal'
                  }}>
                    {String.fromCharCode(65+i)}. {opt}
                    {q.answer === String.fromCharCode(65+i) && <span style={{marginLeft:8,color:'#28a745'}}>✓ Correct</span>}
                  </div>
                ))}
              </div>
              {q.explanation && (
                <div style={{marginTop:12,padding:12,background:'#fff3cd',borderLeft:'4px solid #ffc107',fontSize:14}}>
                  <strong>💡 Explanation:</strong> {q.explanation}
                </div>
              )}
              <div style={{marginTop:12,display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button
                  onClick={() => handleEditQuestion(q, 'mcq', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#ffc107',
                    color:'#000',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  ✏️ Edit
                </button>
                <button
                  onClick={() => handleDeleteQuestion('mcq', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#dc3545',
                    color:'white',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  🗑️ Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Short Answer Questions */}
      {shorts.length > 0 && (
        <section style={{marginBottom:30}}>
          <h3 style={{color:'#28a745',borderBottom:'2px solid #28a745',paddingBottom:8}}>
            ✍️ Short Answer Questions ({shorts.length})
          </h3>
          {shorts.map((q, idx)=>(
            <div key={q.id || idx} style={{
              background:'#f8f9fa',
              padding:16,
              marginBottom:12,
              borderRadius:8,
              border:'1px solid #dee2e6'
            }}>
              <div style={{fontWeight:'bold',marginBottom:12}}>
                Q{idx+1}. {q.question}
              </div>
              {q.answer && (
                <div style={{marginTop:12,padding:12,background:'#d4edda',borderLeft:'4px solid #28a745'}}>
                  <strong>✓ Expected Answer:</strong> {q.answer}
                </div>
              )}
              {q.explanation && (
                <div style={{marginTop:12,padding:12,background:'#fff3cd',borderLeft:'4px solid #ffc107',fontSize:14}}>
                  <strong>💡 Explanation:</strong> {q.explanation}
                </div>
              )}
              <div style={{marginTop:12,display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button
                  onClick={() => handleEditQuestion(q, 'short', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#ffc107',
                    color:'#000',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  ✏️ Edit
                </button>
                <button
                  onClick={() => handleDeleteQuestion('short', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#dc3545',
                    color:'white',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  🗑️ Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Descriptive Questions */}
      {descriptive.length > 0 && (
        <section style={{marginBottom:30}}>
          <h3 style={{color:'#6f42c1',borderBottom:'2px solid #6f42c1',paddingBottom:8}}>
            📖 Descriptive Questions ({descriptive.length})
          </h3>
          {descriptive.map((q, idx)=>(
            <div key={q.id || idx} style={{
              background:'#f8f9fa',
              padding:16,
              marginBottom:12,
              borderRadius:8,
              border:'1px solid #dee2e6'
            }}>
              <div style={{fontWeight:'bold',marginBottom:12}}>
                Q{idx+1}. {q.question}
              </div>
              {q.answer && (
                <div style={{marginTop:12,padding:12,background:'#e7e3fc',borderLeft:'4px solid #6f42c1'}}>
                  <strong>✓ Model Answer:</strong>
                  <div style={{marginTop:8,whiteSpace:'pre-wrap'}}>{q.answer}</div>
                </div>
              )}
              {q.explanation && (
                <div style={{marginTop:12,padding:12,background:'#fff3cd',borderLeft:'4px solid #ffc107',fontSize:14}}>
                  <strong>💡 Explanation:</strong> {q.explanation}
                </div>
              )}
              <div style={{marginTop:12,display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button
                  onClick={() => handleEditQuestion(q, 'descriptive', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#ffc107',
                    color:'#000',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  ✏️ Edit
                </button>
                <button
                  onClick={() => handleDeleteQuestion('descriptive', idx)}
                  style={{
                    padding:'6px 12px',
                    background:'#dc3545',
                    color:'white',
                    border:'none',
                    borderRadius:4,
                    cursor:'pointer',
                    fontSize:12
                  }}
                >
                  🗑️ Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {mcqs.length === 0 && shorts.length === 0 && descriptive.length === 0 && (
        <div style={{textAlign:'center',padding:40,color:'#666'}}>
          No questions found in this question bank.
        </div>
      )}

      {/* Edit Question Modal */}
      {editingQuestion && (
        <div style={{
          position:'fixed',
          top:0,
          left:0,
          right:0,
          bottom:0,
          backgroundColor:'rgba(0,0,0,0.5)',
          display:'flex',
          alignItems:'center',
          justifyContent:'center',
          zIndex:1000,
          overflow:'auto'
        }}>
          <div style={{
            backgroundColor:'white',
            padding:30,
            borderRadius:8,
            maxWidth:700,
            width:'90%',
            maxHeight:'90vh',
            overflow:'auto',
            boxShadow:'0 4px 20px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{marginTop:0}}>✏️ Edit Question</h3>
            
            {/* Question Text */}
            <div style={{marginBottom:15}}>
              <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                Question:
              </label>
              <textarea
                value={editQuestionData.question || ''}
                onChange={(e) => setEditQuestionData({...editQuestionData, question: e.target.value})}
                style={{
                  width:'100%',
                  padding:10,
                  fontSize:14,
                  border:'2px solid #ddd',
                  borderRadius:4,
                  boxSizing:'border-box',
                  minHeight:80,
                  fontFamily:'inherit'
                }}
              />
            </div>

            {/* MCQ Options */}
            {editingQuestion.type === 'mcq' && (
              <div style={{marginBottom:15}}>
                <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                  Options:
                </label>
                {(editQuestionData.options || []).map((opt, i) => (
                  <div key={i} style={{marginBottom:8}}>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const newOpts = [...(editQuestionData.options || [])]
                        newOpts[i] = e.target.value
                        setEditQuestionData({...editQuestionData, options: newOpts})
                      }}
                      style={{
                        width:'100%',
                        padding:8,
                        fontSize:14,
                        border:'2px solid #ddd',
                        borderRadius:4,
                        boxSizing:'border-box'
                      }}
                      placeholder={`Option ${String.fromCharCode(65+i)}`}
                    />
                  </div>
                ))}
                <div style={{marginTop:8}}>
                  <label style={{display:'block',marginBottom:4,fontSize:13,fontWeight:'bold'}}>
                    Correct Answer (Letter):
                  </label>
                  <select
                    value={editQuestionData.answer || 'A'}
                    onChange={(e) => setEditQuestionData({...editQuestionData, answer: e.target.value})}
                    style={{
                      padding:8,
                      fontSize:14,
                      border:'2px solid #ddd',
                      borderRadius:4
                    }}
                  >
                    {(editQuestionData.options || []).map((_, i) => (
                      <option key={i} value={String.fromCharCode(65+i)}>
                        {String.fromCharCode(65+i)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Answer for Short/Descriptive */}
            {(editingQuestion.type === 'short' || editingQuestion.type === 'descriptive') && (
              <div style={{marginBottom:15}}>
                <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                  {editingQuestion.type === 'short' ? 'Expected Answer:' : 'Model Answer:'}
                </label>
                <textarea
                  value={editQuestionData.answer || ''}
                  onChange={(e) => setEditQuestionData({...editQuestionData, answer: e.target.value})}
                  style={{
                    width:'100%',
                    padding:10,
                    fontSize:14,
                    border:'2px solid #ddd',
                    borderRadius:4,
                    boxSizing:'border-box',
                    minHeight: editingQuestion.type === 'descriptive' ? 120 : 60,
                    fontFamily:'inherit'
                  }}
                />
              </div>
            )}

            {/* Explanation */}
            <div style={{marginBottom:20}}>
              <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                Explanation (Optional):
              </label>
              <textarea
                value={editQuestionData.explanation || ''}
                onChange={(e) => setEditQuestionData({...editQuestionData, explanation: e.target.value})}
                style={{
                  width:'100%',
                  padding:10,
                  fontSize:14,
                  border:'2px solid #ddd',
                  borderRadius:4,
                  boxSizing:'border-box',
                  minHeight:60,
                  fontFamily:'inherit'
                }}
              />
            </div>

            <div style={{display:'flex',gap:10,justifyContent:'flex-end'}}>
              <button 
                onClick={() => {
                  setEditingQuestion(null)
                  setEditQuestionData({})
                }}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#6c757d',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={saveQuestionEdit}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#007bff',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StudentDetailsTab() {
  const [students, setStudents] = useState([])
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editingStudent, setEditingStudent] = useState(null)
  const [editName, setEditName] = useState('')

  React.useEffect(() => {
    loadStudents()
  }, [])

  async function loadStudents() {
    try {
      const resp = await fetch('/list_students')
      const data = await resp.json()
      setStudents(data.students || [])
      setLoading(false)
    } catch (err) {
      console.error('Error loading students:', err)
      setLoading(false)
    }
  }

  async function handleEditStudent(student) {
    setEditingStudent(student)
    setEditName(student.name)
  }

  async function saveStudentEdit() {
    if (!editName.trim()) {
      alert('Student name cannot be empty')
      return
    }

    try {
      const resp = await fetch(`/update_student/${editingStudent._id}`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ name: editName.trim() })
      })

      if (resp.ok) {
        alert('✅ Student updated successfully!')
        setEditingStudent(null)
        setEditName('')
        await loadStudents()
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to update student'}`)
      }
    } catch (err) {
      console.error('Error updating student:', err)
      alert('❌ Error updating student')
    }
  }

  async function handleDeleteStudent(student, event) {
    // Stop propagation to prevent triggering the card click
    event.stopPropagation()

    if (!confirm(`⚠️ Are you sure you want to delete student "${student.name}"?\n\nThis will permanently delete:\n- All answer history\n- Performance statistics\n\nThis action cannot be undone!`)) {
      return
    }

    try {
      const resp = await fetch(`/delete_student/${student._id}`, {
        method: 'DELETE'
      })

      if (resp.ok) {
        alert('✅ Student deleted successfully!')
        await loadStudents()
        // If the deleted student was selected, clear selection
        if (selectedStudent && selectedStudent._id === student._id) {
          setSelectedStudent(null)
        }
      } else {
        const data = await resp.json()
        alert(`❌ Error: ${data.error || 'Failed to delete student'}`)
      }
    } catch (err) {
      console.error('Error deleting student:', err)
      alert('❌ Error deleting student')
    }
  }

  function calculateAccuracy(student) {
    if (student.total_questions === 0) return 0
    return ((student.correct_answers / student.total_questions) * 100).toFixed(1)
  }

  function getQuestionTypeEmoji(type) {
    switch(type) {
      case 'mcq': return '📝'
      case 'short': return '✍️'
      case 'descriptive': return '📄'
      default: return '❓'
    }
  }

  function formatTimestamp(timestamp) {
    if (!timestamp) return 'N/A'
    const date = new Date(timestamp)
    return date.toLocaleString()
  }

  if (loading) {
    return <div style={{padding:20}}>Loading student data...</div>
  }

  if (students.length === 0) {
    return (
      <div style={{padding:40,textAlign:'center',color:'#666'}}>
        <h2>📊 Student Performance Tracker</h2>
        <p>No student data available yet.</p>
        <p>Students will appear here after they answer questions in the CV tab.</p>
      </div>
    )
  }

  return (
    <div style={{padding:20}}>
      <h2>📊 Student Performance Tracker</h2>
      <p style={{color:'#666',marginBottom:20}}>Track student progress and answer history</p>

      {!selectedStudent ? (
        // Student List View
        <div>
          <h3>All Students ({students.length})</h3>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(300px, 1fr))',gap:20}}>
            {students.map(student => (
              <div 
                key={student._id} 
                style={{
                  border:'1px solid #ddd',
                  borderRadius:8,
                  padding:15,
                  cursor:'pointer',
                  transition:'all 0.3s',
                  backgroundColor:'#fff',
                  position:'relative'
                }}
                onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)'}
                onMouseLeave={e => e.currentTarget.style.boxShadow = 'none'}
                onClick={() => setSelectedStudent(student)}
              >
                <h3 style={{marginTop:0,color:'#007bff'}}>👤 {student.name}</h3>
                <div style={{fontSize:14,color:'#666'}}>
                  <p><strong>Total Questions:</strong> {student.total_questions}</p>
                  <p><strong>Correct Answers:</strong> {student.correct_answers}</p>
                  <p>
                    <strong>Accuracy:</strong>{' '}
                    <span style={{
                      color: calculateAccuracy(student) >= 70 ? '#28a745' : calculateAccuracy(student) >= 50 ? '#ffc107' : '#dc3545',
                      fontWeight:'bold'
                    }}>
                      {calculateAccuracy(student)}%
                    </span>
                  </p>
                  <p><strong>Last Activity:</strong> {formatTimestamp(student.last_activity)}</p>
                </div>
                
                {/* Action buttons */}
                <div style={{display:'flex',gap:10,marginTop:15}}>
                  <button 
                    style={{
                      flex:1,
                      padding:'8px 16px',
                      backgroundColor:'#007bff',
                      color:'white',
                      border:'none',
                      borderRadius:4,
                      cursor:'pointer'
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedStudent(student)
                    }}
                  >
                    👁️ View Details
                  </button>
                  <button 
                    style={{
                      padding:'8px 12px',
                      backgroundColor:'#ffc107',
                      color:'#000',
                      border:'none',
                      borderRadius:4,
                      cursor:'pointer'
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleEditStudent(student)
                    }}
                    title="Edit student"
                  >
                    ✏️
                  </button>
                  <button 
                    style={{
                      padding:'8px 12px',
                      backgroundColor:'#dc3545',
                      color:'white',
                      border:'none',
                      borderRadius:4,
                      cursor:'pointer'
                    }}
                    onClick={(e) => handleDeleteStudent(student, e)}
                    title="Delete student"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        // Student Detail View
        <div>
          <button 
            onClick={() => setSelectedStudent(null)}
            style={{
              marginBottom:20,
              padding:'8px 16px',
              backgroundColor:'#6c757d',
              color:'white',
              border:'none',
              borderRadius:4,
              cursor:'pointer'
            }}
          >
            ← Back to All Students
          </button>

          <div style={{
            border:'2px solid #007bff',
            borderRadius:8,
            padding:20,
            marginBottom:30,
            backgroundColor:'#f8f9fa'
          }}>
            <h2 style={{marginTop:0,color:'#007bff'}}>👤 {selectedStudent.name}</h2>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))',gap:20,marginTop:20}}>
              <div style={{backgroundColor:'white',padding:15,borderRadius:8,textAlign:'center'}}>
                <div style={{fontSize:32,fontWeight:'bold',color:'#007bff'}}>
                  {selectedStudent.total_questions}
                </div>
                <div style={{color:'#666'}}>Total Questions</div>
              </div>
              <div style={{backgroundColor:'white',padding:15,borderRadius:8,textAlign:'center'}}>
                <div style={{fontSize:32,fontWeight:'bold',color:'#28a745'}}>
                  {selectedStudent.correct_answers}
                </div>
                <div style={{color:'#666'}}>Correct Answers</div>
              </div>
              <div style={{backgroundColor:'white',padding:15,borderRadius:8,textAlign:'center'}}>
                <div style={{
                  fontSize:32,
                  fontWeight:'bold',
                  color: calculateAccuracy(selectedStudent) >= 70 ? '#28a745' : calculateAccuracy(selectedStudent) >= 50 ? '#ffc107' : '#dc3545'
                }}>
                  {calculateAccuracy(selectedStudent)}%
                </div>
                <div style={{color:'#666'}}>Accuracy</div>
              </div>
            </div>
          </div>

          <h3>📝 Answer History</h3>
          {selectedStudent.answers && selectedStudent.answers.length > 0 ? (
            <div style={{display:'flex',flexDirection:'column',gap:15}}>
              {selectedStudent.answers.map((answer, idx) => (
                <div 
                  key={idx}
                  style={{
                    border:`2px solid ${answer.is_correct ? '#28a745' : '#dc3545'}`,
                    borderRadius:8,
                    padding:15,
                    backgroundColor: answer.is_correct ? '#d4edda' : '#f8d7da'
                  }}
                >
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
                    <span style={{fontWeight:'bold',fontSize:18}}>
                      {getQuestionTypeEmoji(answer.question_type)} Question #{idx + 1}
                    </span>
                    <span style={{
                      padding:'4px 12px',
                      borderRadius:20,
                      backgroundColor: answer.is_correct ? '#28a745' : '#dc3545',
                      color:'white',
                      fontSize:12,
                      fontWeight:'bold'
                    }}>
                      {answer.is_correct ? '✓ CORRECT' : '✗ INCORRECT'}
                      {answer.question_type === 'descriptive' && ` (${answer.score}%)`}
                      {answer.question_type === 'short' && answer.score && ` (${answer.score.toFixed(1)}%)`}
                    </span>
                  </div>

                  <div style={{marginBottom:10}}>
                    <strong>Question:</strong>
                    <div style={{marginTop:5,padding:10,backgroundColor:'rgba(255,255,255,0.7)',borderRadius:4}}>
                      {answer.question}
                    </div>
                  </div>

                  <div style={{marginBottom:10}}>
                    <strong>Student's Answer:</strong>
                    <div style={{marginTop:5,padding:10,backgroundColor:'rgba(255,255,255,0.7)',borderRadius:4}}>
                      {answer.student_answer}
                    </div>
                  </div>

                  <div style={{marginBottom:10}}>
                    <strong>Correct Answer:</strong>
                    <div style={{marginTop:5,padding:10,backgroundColor:'rgba(255,255,255,0.7)',borderRadius:4}}>
                      {answer.correct_answer}
                    </div>
                  </div>

                  <div style={{fontSize:12,color:'#666',marginTop:10}}>
                    <strong>Answered:</strong> {formatTimestamp(answer.timestamp)} | 
                    <strong> Type:</strong> {answer.question_type.toUpperCase()}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{color:'#666',textAlign:'center',padding:20}}>No answer history available.</p>
          )}
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div style={{
          position:'fixed',
          top:0,
          left:0,
          right:0,
          bottom:0,
          backgroundColor:'rgba(0,0,0,0.5)',
          display:'flex',
          alignItems:'center',
          justifyContent:'center',
          zIndex:1000
        }}>
          <div style={{
            backgroundColor:'white',
            padding:30,
            borderRadius:8,
            maxWidth:500,
            width:'90%',
            boxShadow:'0 4px 20px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{marginTop:0}}>✏️ Edit Student</h3>
            <div style={{marginBottom:20}}>
              <label style={{display:'block',marginBottom:8,fontWeight:'bold'}}>
                Student Name:
              </label>
              <input 
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                style={{
                  width:'100%',
                  padding:10,
                  fontSize:16,
                  border:'2px solid #ddd',
                  borderRadius:4,
                  boxSizing:'border-box'
                }}
                autoFocus
                onKeyPress={(e) => {
                  if (e.key === 'Enter') saveStudentEdit()
                }}
              />
            </div>
            <div style={{display:'flex',gap:10,justifyContent:'flex-end'}}>
              <button 
                onClick={() => {
                  setEditingStudent(null)
                  setEditName('')
                }}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#6c757d',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={saveStudentEdit}
                style={{
                  padding:'10px 20px',
                  backgroundColor:'#007bff',
                  color:'white',
                  border:'none',
                  borderRadius:4,
                  cursor:'pointer'
                }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

